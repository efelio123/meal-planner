import XCTest

final class WidgetStoreTests:XCTestCase {
  override func tearDownWithError() throws {
    let store=try WidgetStore();try store.activate(nil)
    while true {
      let rows=try store.revocations();if rows.isEmpty { break }
      for row in rows { if let generation=row["generation"] { try store.didRevoke(generation) } }
    }
  }
  let session="fixture-session"
  var scope:String { session+"|home" }
  func setupBinding() throws -> (WidgetStore,WidgetJSON,WidgetJSON) {
    let store=try WidgetStore();try store.activate(nil);try store.activate(scope)
    let settings:WidgetJSON=["scope":scope,"api_origin":"https://fixture.invalid","user_id":"test-user","household_id":"test-home","week_start":1,"theme":["light":[:],"dark":[:]]]
    var config=try store.prepare(settings,false);config["registered"]=true;config["expires_at"]=ISO8601DateFormatter().string(from:Date().addingTimeInterval(86400));try store.update(config)
    let snapshot:WidgetJSON=["schema_version":1,"snapshot_version":1,"can_check":true,"shopping":["unpurchased_count":1,"items":[]],"plan":["days":Array(repeating:["date":"2026-11-02","meals":[]],count:7)]]
    try store.commit(config,snapshot,[],false)
    return (store,config,snapshot)
  }
  func testPublicationAndOldResponsesPreservePendingAndNewerSnapshot() throws {
    let(store,config,snapshot)=try setupBinding();let generation=config["generation"] as! String
    try store.enqueue(generation,"item",1)
    var newer=snapshot;newer["snapshot_version"]=3;try store.commit(config,newer,[],false)
    try store.commit(config,snapshot,[],false)
    XCTAssertEqual((try store.presentation()["snapshot"] as? WidgetJSON)?["snapshot_version"] as? Int,3)
    XCTAssertEqual(try store.pending(config).count,1)
    let action=try store.pending(config)[0]
    try store.commit(config,newer,[action["operation_id"] as! String],false)
    XCTAssertEqual(try store.pending(config).count,0)
  }
  func testSameSessionFencePreservesOfflineWorkButNewSessionClearsIt() throws {
    let(store,config,_)=try setupBinding();try store.enqueue(config["generation"] as! String,"item",1)
    try store.verifySession(session)
    XCTAssertEqual(try store.pending(config).count,1)
    try store.verifySession("different-session")
    XCTAssertNil(try store.context());XCTAssertEqual(try store.presentation()["pending_count"] as? Int,0)
    XCTAssertTrue(try store.revocations().contains { $0["generation"]==config["generation"] as? String })
  }
  func testAccountSignOutClearsWidgetDataAndReopensInSignedOutState() throws {
    let(store,config,snapshot)=try setupBinding()
    let generation=config["generation"] as! String
    try store.enqueue(generation,"item",1)
    try store.select(generation,"plan",0)
    try store.verifySession(nil)
    let state=try WidgetStore().presentation()
    XCTAssertEqual(state["signed_out"] as? Bool,true)
    XCTAssertEqual(state["enabled"] as? Bool,false)
    XCTAssertEqual(state["pending_count"] as? Int,0)
    XCTAssertNil(state["snapshot"])
    XCTAssertTrue((state["config"] as? WidgetJSON)?.isEmpty == true)
    XCTAssertThrowsError(try store.commit(config,snapshot,[],false))
    XCTAssertThrowsError(try store.enqueue(generation,"item",1))
    XCTAssertTrue(try store.revocations().contains { $0["generation"]==generation })
    try store.verifySession(session)
    XCTAssertEqual(try store.presentation()["signed_out"] as? Bool,false)
    XCTAssertNil(try store.presentation()["snapshot"])
  }
  func testMissingBindingWithAnActiveSessionDoesNotAskToSignInAgain() throws {
    let store=try WidgetStore()
    try store.verifySession(nil)
    XCTAssertEqual(try store.presentation()["signed_out"] as? Bool,true)
    try store.verifySession(session)
    XCTAssertEqual(try store.presentation()["signed_out"] as? Bool,false)
    XCTAssertEqual(try store.presentation()["enabled"] as? Bool,false)
  }
  func testOldScopeResponsesAndTapsCannotMutateNewScope() throws {
    let(store,config,snapshot)=try setupBinding()
    try store.activate(session+"|another-home")
    XCTAssertThrowsError(try store.commit(config,snapshot,[],false))
    XCTAssertThrowsError(try store.enqueue(config["generation"] as! String,"item",1))
    XCTAssertNil(try store.presentation()["snapshot"])
  }
  func testCredentialNeverAppearsInSharedSnapshotOrDatabaseState() throws {
    let(store,config,_)=try setupBinding()
    let secret=try WidgetVault.read(config["generation"] as! String)
    XCTAssertFalse(try widgetString(store.presentation()).contains(secret))
    XCTAssertFalse(try widgetString(store.revocations()).contains(secret))
    try store.activate(nil)
    XCTAssertNil(try store.presentation()["snapshot"])
  }
  func testAnUnconfirmedRegistrationCanRetryWithoutDiscardingItsBinding() throws {
    let(store,original,_)=try setupBinding();var config=original
    config["registered"]=false;config.removeValue(forKey:"expires_at");try store.update(config)
    try store.fail("offline",config)
    XCTAssertEqual(try store.presentation()["needs_reconnect"] as? Bool,false)
    let retry=try store.prepare(config,false)
    XCTAssertEqual(retry["generation"] as? String,config["generation"] as? String)
  }
  func testExpiredConnectionCannotQueueOrDisplayHouseholdData() throws {
    let(store,original,_)=try setupBinding();var config=original
    config["expires_at"]=ISO8601DateFormatter().string(from:Date().addingTimeInterval(-60));try store.update(config)
    XCTAssertNil(try store.presentation()["snapshot"])
    XCTAssertThrowsError(try store.enqueue(config["generation"] as! String,"item",1))
  }
  func shoppingSnapshot(_ original:WidgetJSON,_ count:Int,_ version:Int) -> WidgetJSON {
    var snapshot=original;snapshot["snapshot_version"]=version
    snapshot["shopping"]=["unpurchased_count":count,"items":(0..<count).map { ["id":"item-\($0)","name":"Item \($0)","check_version":1] as WidgetJSON }]
    return snapshot
  }
  func testShoppingPagesCoverEveryCachedItemAndClampAtBothEnds() {
    for size in [3,7] {
      for count in [0,1,3,7,8,40] {
        let first=WidgetShoppingPage(items:count,size:size,requested:-1)
        XCTAssertEqual(first.index,0)
        var visited:[Int]=[]
        for requested in 0..<first.count { visited += WidgetShoppingPage(items:count,size:size,requested:requested).range }
        XCTAssertEqual(visited,Array(0..<count))
        let last=WidgetShoppingPage(items:count,size:size,requested:Int.max)
        XCTAssertEqual(last.index,first.count-1)
        XCTAssertLessThanOrEqual(last.range.count,size)
      }
    }
  }
  func testShoppingPageSurvivesOfflineAndViewChangesWithIndependentSizes() throws {
    let(store,config,original)=try setupBinding();let generation=config["generation"] as! String
    try store.commit(config,shoppingSnapshot(original,15,2),[],false)
    try store.selectShoppingPage(generation,3,3);try store.selectShoppingPage(generation,1,7)
    try store.select(generation,"plan",4);try store.fail("offline",config)
    let reopened=try WidgetStore();let state=try reopened.presentation()
    XCTAssertEqual(state["shopping_page_3"] as? Int,3)
    XCTAssertEqual(state["shopping_page_7"] as? Int,1)
    XCTAssertEqual(state["view"] as? String,"plan")
    try reopened.selectShoppingPage(generation,4,3)
    XCTAssertEqual(try store.presentation()["shopping_page_3"] as? Int,4)
  }
  func testShoppingPageClampsAfterConfirmedRemovalAndDoesNotReturnWhenListGrows() throws {
    let(store,config,original)=try setupBinding();let generation=config["generation"] as! String
    try store.commit(config,shoppingSnapshot(original,8,2),[],false)
    try store.selectShoppingPage(generation,2,3);try store.selectShoppingPage(generation,1,7)
    try store.enqueue(generation,"item-7",1)
    try store.selectShoppingPage(generation,0,3)
    XCTAssertEqual(try store.pending(config).count,1,"Paging must preserve queued checkoffs")
    try store.selectShoppingPage(generation,2,3)
    let action=try store.pending(config)[0]["operation_id"] as! String
    try store.commit(config,shoppingSnapshot(original,6,3),[action],false)
    XCTAssertEqual(try store.presentation()["shopping_page_3"] as? Int,1)
    XCTAssertEqual(try store.presentation()["shopping_page_7"] as? Int,0)
    try store.commit(config,shoppingSnapshot(original,15,4),[],false)
    XCTAssertEqual(try store.presentation()["shopping_page_3"] as? Int,1)
    try store.commit(config,shoppingSnapshot(original,0,5),[],false)
    XCTAssertEqual(try store.presentation()["shopping_page_3"] as? Int,0)
    XCTAssertEqual(try store.pending(config).count,0)
  }
  func testStaleOrInvalidPageActionsCannotChangeANewHousehold() throws {
    let(store,config,original)=try setupBinding();let generation=config["generation"] as! String
    try store.commit(config,shoppingSnapshot(original,15,2),[],false)
    try store.selectShoppingPage(generation,3,3)
    try store.selectShoppingPage("old-generation",0,3)
    try store.selectShoppingPage(generation,0,4)
    XCTAssertEqual(try store.presentation()["shopping_page_3"] as? Int,3)
    try store.activate(session+"|another-home")
    try store.selectShoppingPage(generation,3,3)
    XCTAssertEqual(try store.presentation()["shopping_page_3"] as? Int,0)
    XCTAssertNil(try store.presentation()["snapshot"])
  }
  func planSnapshot(_ original:WidgetJSON,zone:String="America/Phoenix") -> WidgetJSON {
    var snapshot=original;snapshot["time_zone"]=zone;snapshot["snapshot_version"]=2
    snapshot["plan"]=["days":(2...8).map { ["date":String(format:"2026-11-%02d",$0),"meals":[]] as WidgetJSON }]
    return snapshot
  }
  func testPlanDefaultsToTodayAndManualSelectionExpiresAtHouseholdMidnight() throws {
    let(store,originalConfig,original)=try setupBinding();var config=originalConfig
    config["expires_at"]="2030-01-01T00:00:00Z";try store.update(config)
    let snapshot=planSnapshot(original);try store.commit(config,snapshot,[],false)
    let before=widgetDate("2026-11-04T06:59:59Z")!,after=widgetDate("2026-11-04T07:00:00Z")!
    let generation=config["generation"] as! String
    XCTAssertEqual(try store.presentation(now:before)["day"] as? Int,1,"Default follows Tuesday, not the first weekday")
    try store.select(generation,"plan",6,now:before)
    XCTAssertEqual(try store.presentation(now:before)["day"] as? Int,6)
    try store.select(generation,"shopping",nil,now:before)
    try store.select(generation,"plan",nil,now:before)
    XCTAssertEqual(try store.presentation(now:before)["day"] as? Int,6,"Tabs must not overwrite a manually chosen date")
    XCTAssertEqual(try store.presentation(now:after)["day"] as? Int,2,"Midnight returns to Wednesday")
    XCTAssertEqual(try WidgetStore().presentation(now:after)["day"] as? Int,2)
    try store.fail("offline",config)
    XCTAssertEqual(try store.presentation(now:after)["day"] as? Int,2,"Rollover is local, without API access")
    XCTAssertEqual(try store.presentation(now:widgetDate("2026-11-09T18:00:00Z")!)["day"] as? Int,-1,"An old week must not be relabeled as Today")
  }
  func testPlanManualDateUsesISODateAcrossReorderedWeekAndZoneChanges() {
    var snapshot=planSnapshot([:]);let now=widgetDate("2026-11-04T06:00:00Z")!
    let resolve:(WidgetJSON)->Int = { WidgetPlanDay(snapshot:$0,selected:"2026-11-07",selectedOn:"2026-11-03",selectedZone:"America/Phoenix",now:now).index }
    XCTAssertEqual(resolve(snapshot),5)
    snapshot["plan"]=["days":(4...10).map { ["date":String(format:"2026-11-%02d",$0)] as WidgetJSON }]
    XCTAssertEqual(resolve(snapshot),3,"Keep a date, not an index from the old week")
    snapshot["time_zone"]="UTC"
    XCTAssertEqual(resolve(snapshot),0,"Changed zone invalidates the old daily override")
  }
  func testPlanMidnightTimelineHandlesDSTAndIncludesCredentialExpiry() {
    let snapshot=planSnapshot([:],zone:"America/New_York")
    let now=widgetDate("2026-11-01T04:30:00Z")!,expiry=widgetDate("2026-11-01T09:00:00Z")!
    let dates=WidgetPlanDay.timelineDates(now:now,snapshot:snapshot,expiry:expiry)
    XCTAssertEqual(dates.first,now);XCTAssertTrue(dates.contains(expiry))
    XCTAssertTrue(dates.contains(widgetDate("2026-11-02T05:00:00Z")!))
    XCTAssertTrue(dates.contains(widgetDate("2026-11-03T05:00:00Z")!))
    XCTAssertEqual(WidgetPlanDay.dateKey(now,snapshot),"2026-11-01")
    XCTAssertEqual(WidgetPlanDay.dateKey(widgetDate("2026-11-02T04:59:59Z")!,snapshot),"2026-11-01")
  }

}
