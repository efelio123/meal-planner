# Original batched feedback and frozen review index

Snapshot prepared December 15, 2026 from `docs/qa/family-trial-review-checklist.md`.

The following source text is preserved without rewriting its original reports. Its November 4 installed-build table and some pending/deployment language are historical. Use the main handoff and November 29/December 7 operational records for current delivery, and the later explicit acceptances for superseding decisions. An unchecked new-audit cell does not mean unimplemented.

---

# Family-trial review checklist

Reconciled November 4, 2026 against the original family-trial notes, follow-up
plans/QA records, explicit user acceptances and current phone-delivery metadata.
This is the review index for the last two family-trial rounds. Original batched
reports are preserved verbatim below alongside their mapped IDs and status. Historical plans
retain their per-step records; use this checkpoint for current status.

## How to read and update

- ✅ = implemented/fixed in the agreed scope. This does not claim a fresh
  per-item retest by Felipe or identical delivery on every phone.
- ◐ = implemented with platform/device acceptance still pending.
- ☐ = future/unimplemented work or the explicitly stated pending check.
- Watch = earlier report no longer reproducible; no claimed code repair.
- Every Review cell starts unchecked for this new audit. Only mark it after
  Felipe reports that exact item passing. General past acceptance is retained
  as history, not substituted for his requested new pass.
- Use disposable items/recipes for destructive Clear/Delete tests. Calendar
  cleanup is limited to explicitly selected app-owned exports.

## Installed builds / review scope

| Device | Current checkpoint |
| --- | --- |
| Felipe iPhone | b25c410: latest Shopping search and entry-heading fixes, with prior Calendar/widget follow-ups. Use this for the new iOS review. |
| Loryn iPhone | 2622b77: earlier build; later Calendar feedback/trigger/picker fixes, widget Today/automatic availability and combined Shopping search require an update before comparing those rows. |
| Dad Samsung S26 | 46ed260: corrected Android app installed; reaches sign-in. Father account setup, family join and widget placement/testing deferred by Felipe. Private API browser health confirmed. |

API/database remain the Mac family trial. No trial data reset. Recent repair and
review work is committed on feature branches; this checklist does not imply a
new main merge, CI run, phone update or broad Android acceptance.

## Original bugs

| ID | Item to verify | Implementation | New review |
| --- | --- | --- | --- |
| B01 | Household details: bottom content/actions clear the navigation bar. | ✅ | ☐ |
| B02 | My households: last row and actions stay reachable after scrolling. | ✅ | ☐ |
| B03 | Manage Categories: last category/actions clear navigation. | ✅ | ☐ |
| B04 | Household Catalog items do not show an empty More details disclosure. | ✅ | ☐ |
| B05 | Recipe ingredient creation: Create/Manage Store and Shopping Unit open visibly and return to the correct draft; edit names prefill. | ✅ | ☐ |
| B06 | New recipe ingredients use the saved Catalog recipe unit without overwriting existing overrides. | ✅ | ☐ |
| B07 | Ingredient amount accepts fractions and mixed fractions such as 2 2/3. Numeric-keypad trial rejected; original regular keyboard restored locally. | ✅ | ✅ |
| B08 | Reopened November 4: both custom-unit actions were covered. Modal-coordinate correction now clears search and custom-entry footers; Felipe confirms both visible on iPhone. | ✅ Fixed and accepted | ✅ |
| B09 | Create Food item stays pinned/reachable below long ingredient search results. | ✅ | ☐ |
| B10 | Pull-to-refresh Recipes shows additions from another household member; preserves search/view. | ✅ | ☐ |
| B11 | Catalog Edit opened blank: Felipe explicitly marks resolved on November 4 after retesting existing values. No speculative loading repair was made. | ✅ Resolved by retest | ✅ |
| B12 | Re-adding a purchased item unchecks it even with unchanged amount; preserves amount/unit/store. | ✅ | ☐ |
| B13 | Create/Edit category forms align consistently across Food, Household and entry origins. | ✅ | ☐ |

## Original features and later weekly-essentials idea

| ID | Item to verify | Implementation | New review |
| --- | --- | --- | --- |
| F01 | Reorder ingredients with three-line handles, animated lift/reflow/drop, and saved order. | ✅ | ☐ |
| F02 | One complete recipe-unit list; no separate Volume/Mass/Count picker. | ✅ | ☐ |
| F03 | Clear purchased items while leaving needed items, across all stores. | ✅ | ☐ |
| F04 | Store/Category group headings and collapse/expand, including during search; flat sorts stay flat. | ✅ | ☐ |
| F05 | Shopping search now finds list and Catalog items, with Add/Add again, confirmation, scoped Create and Store-filter explanations. | ✅ | ☐ |
| F06 | Swipe planned meals to reveal Delete; longer swipe deletes using the same 65% behavior as Shopping. | ✅ | ☐ |
| F07 | Side-by-side Leftovers/Eating out choices add immediately; optional meal/restaurant details display in Plan. | ✅ | ☐ |
| F08 | Create from an unsuccessful ingredient/Store/Shopping Unit search prefills the searched name. Extended locally to Plan recipe search → Create recipe. | ✅ Plan extension accepted; original-origin audit remains pending | ☐ |
| F09 | Named recipe ingredient sections, ordering, assignment, editing/removal and Other ingredients. | ✅ | ☐ |
| F10 | Import whole recipe or one section from searchable recipes; independent editable ingredients; whole recipe also imports directions. | ✅ | ☐ |
| F11 | Personal planning-week start and horizontal dates; Review shopping needs supports an editable inclusive 1-31-day range. | ✅ | ☐ |
| F12 | Optional calendar sync: Apple/iCloud accepted. One designated syncing phone; new/existing calendar and editable meal times. Android implementation awaits device validation. | ◐ | ☐ |
| F13 | Shopping tab badge counts all unpurchased household items. | ✅ | ☐ |
| F14 | Meal Planner, Phone and Green palettes; phone light/dark support; first-use chooser and Appearance settings. | ✅ | ☐ |
| F15 | Owners administer the household; Members default to full content access; per-member action permissions and section master checkboxes. | ✅ | ☐ |
| F16 | Small count and larger Shopping/Plan widgets, checkoffs and offline Pending. iPhone accepted; Android installed, widget setup/interaction review pending. | ◐ | ☐ |
| F17 | Weekly essentials: remember easily forgotten Food/household items and remind users to review them. | ☐ Future idea | ☐ |

## Follow-up fixes and refinements

| ID | Item to verify | Implementation | New review |
| --- | --- | --- | --- |
| R01 | Audit all pages for bottom/keyboard clipping; record shared layout and new-sheet prevention rules. | ✅ | ☐ |
| R02 | Fix clipped emoji throughout the app, including the category emoji input. | ✅ | ☐ |
| R03 | Shopping Create/Manage Store/Unit has Back; returns to the picker, preserving search/draft. Nested Store edits prefill names. | ✅ | ☐ |
| R04 | Blank ingredient amount displays/saves as To taste even when a default unit is selected. | ✅ | ☐ |
| R05 | Ingredient drag separators stay in place, no top-drop border flash; grab produces a small vibration. | ✅ | ☐ |
| R06 | Remove the extra blank gap above the Shopping search keyboard. | ✅ | ☐ |
| R07 | Editing an Already on Shopping item from shopping-needs review stays in Plan and returns to that review. | ✅ | ☐ |
| R08 | Shopping amount accepts .5 and normalizes it to 0.5. | ✅ | ☐ |
| R09 | Add section sheet is visible; Manage sections header/body/footer do not overlap. | ✅ | ☐ |
| R10 | New/Edit recipe warns before discarding unsaved changes via Back or double-tapping Recipes; Keep editing/Discard work. | ✅ | ☐ |
| R11 | Larger section titles; Other ingredients appears after named sections. | ✅ | ☐ |
| R12 | Manage sections beside Ingredients; per-section plus; one main Add ingredient action remains below. | ✅ | ☐ |
| R13 | Section manager names and ingredient Edit/Remove/drag controls center vertically. | ✅ | ☐ |
| R14 | Ingredient details top-right Add submits; sectioned details start expanded; existing ingredient uses Save. | ✅ | ☐ |
| R15 | Add section is top-right when no sections exist and below ingredients once a section exists; import captions/count wording simplified. | ✅ | ☐ |
| R16 | New Members and Owner-to-Member demotion start with all content permissions; remove the old shopping-only warning/default. | ✅ | ☐ |
| R17 | Permissions checkboxes on the far right; larger main section labels and consistent action-label sizes. | ✅ | ☐ |
| R18 | Main Apricot theme first/default, named Meal Planner; Phone second, Green third; preview plus centered. Final app name remains a placeholder. | ✅ | ☐ |
| R19 | Calendar account picker shows actual accounts without repeated calendar entries; initial Enable/partial setup recovery; no duplicate Enable buttons. | ✅ | ☐ |
| R20 | Calendar actions use visible buttons, including Cancel/Retry; Disconnect/change retains red text. | ✅ | ☐ |
| R21 | First calendar setup shows progress popup and explicit success/error; routine sync does not replay it. | ✅ | ☐ |
| R22 | Calendar sync on opening/returning to app and relevant saved event changes; no navigation/GET polling or unrelated-change sync. | ✅ | ☐ |
| R23 | Long Calendar/account selector lists scroll at medium/expanded height; last option remains reachable. | ✅ Recheck scrolling | ☐ |
| R24 | Plan widget defaults to Today; manual day selection lasts that day and resets next midnight. | ✅ Overnight recheck | ☐ |
| R25 | iPhone medium/large Shopping widgets page through items with arrows instead of unsupported native scrolling. | ✅ | ☐ |
| R26 | Widgets available automatically; Profile keeps Refresh/status rather than an enable switch. | ✅ | ☐ |
| R27 | Welcome/sign-in/sign-up/onboarding/error headings use non-clipping title metrics. | ✅ Recheck entry pages | ☐ |
| R28 | Android optimized-release startup crash fixed; corrected app installed and observed at sign-in on Samsung. | ✅ | ☐ |
| R29 | Ingredient details shows a chevron and opens shared Catalog details/Edit; Back keeps ingredient and recipe drafts, in Recipes and Plan. | ✅ | ✅ |
| R30 | Category edit has a labelled bordered name field; read-only Food/Household type keeps the short Type label. | ✅ | ✅ |
| R31 | Tapping a recipe in Add meal adds it immediately to the chosen day/slot; rapid taps add once, failures allow retry. Extended locally to replacement recipe taps; other edits retain Save. | ✅ | ✅ |
| R32 | Plan recipe search → Create recipe seeds the searched name once; saving the created recipe returns and adds it to the retained day/slot. | ✅ | ✅ |
| R33 | Plan Create recipe stays in a fixed footer above search keyboard/suggestions; same native footer pattern as Add ingredient. | ✅ | ✅ |

## Outstanding additions / known follow-ups

| ID | Item to verify | Implementation | New review |
| --- | --- | --- | --- |
| X01 | Sectioned directions, including importing the directions associated with one section. | ☐ Future | ☐ |
| X02 | Manage/delete previously kept calendar exports after switching to a separate calendar destination. | ☐ Future | ☐ |
| X03 | Stale Previous exports history flag after choosing Remove synced meals. | ☐ Known follow-up | ☐ |

## Your original batched notes (verbatim)

The text below preserves Felipe's spelling, capitalization, punctuation and
phrasing from the chat. Multi-line reports use line breaks inside table cells;
combined requests retain all mapped IDs. Quoted historical requests are source
material, not new instructions or a reversal of subsequent approved decisions.
For example, three dots became a three-line drag handle, Member defaults became
full product access, and Shopping search expanded to include Catalog results.
Current expected behavior/status remains in the review tables above.
No new review checkbox is checked by adding these quotations.

### Original Meal Planner Notes batch

| ID(s) | Your exact text | Implementation |
| --- | --- | --- |
| B01, B02, B03 | Sheets that are not properly displaying their full height. The bottom of the page is hidden behind nav:<br>- Household details<br>- My households<br>- Manage Categories | ✅ |
| B04 | Remove more details option from household items in create catalog item. There are no extra details for household items | ✅ |
| B05 | When creating a recipe and adding an ingredient, user cannot create a new store in the store selection. User can pick a store but if the store doesn’t exist, tapping create store or manage stores does not open the store pages, it just stays in the same page.<br>This same thing happens when trying to create or manage a shopping unit. This is actually a pretty big bug that we are having. Turns out if I hit create store or create shopping unit, the actual create page opens in the recipes or catalog page but the user doesn’t see it. So the user stays in the add ingredient page but the app thinks the other page is open. Then if the user saves the item, the item saves but the pages never close or return the user to where they’re supposed to go. We need to tackle this in depth separate from the other bugs to make sure we understand what’s happening and fix it correctly. | ✅ |
| B06 | Default unit for ingredients does not populate properly when adding that ingredient to a recipe. Butters base unit for recipes was set to tablespoon, but when adding it to a recipe, it defaults to no unit. | ✅ |
| B07 | Ingredient details amount field should show the regular keyboard so user can add fractions like 2 2/3 | ✅ |
| B08 | In ingredient details, when selecting a unit, the use custom unit button is hidden behind the keyboard and user can’t see it | ✅ |
| B09 | When the select ingredient sheet open, if the list has items, the add new item button gets hidden at the bottom of the screen. The add new item button should anchor to the bottom even if the list is long. | ✅ |
| F01 | When creating or editing a recipe, add the 3 dot visual at the very right of each ingredient row and allow user to reorder ingredients. Save the order of the ingredients. | ✅ |
| F02 | Need to work on the measurement unit section as it’s still a bit confusing. I think we remove the picker of volume mass count. And just let the user pick the unit from a list that includes all options. | ✅ |
| B10 | Add pull down refresh to the recipes page to refresh all recipes. Lo added some recipes and I have no way to refresh that page and see them | ✅ |
| B11 | In the catalog page, when trying to edit an item, the edit item page opens but all the fields are blank. | Watch |
| B12 | In the shopping list, if there is an item checked off, and I try to add that item to the list, it stays checked no matter what. The behavior I want is that if I add an item to the list, it should become unchecked even if I leave the amount the same. I think that would make sense. | ✅ |
| F03 | We have a clear list button at the bottom of the list, but I also want a way to clear only the checked items, and leave the items that are still needed. | ✅ |
| B13 | When creating a new category. The create page and its forks don’t look good. Not aligned and not pretty | ✅ |
| F04 | When sorting the shopping list by category, there’s no way to tell what categories we’re looking at. We can add a small text to show the categories divided, maybe a way to expand and collapse them as well. These only show up when sorting by category. Same with Store. Sorting by alphabetical, or recently added would not show these. | ✅ |
| F05 | Add a search bar to the shopping list. I think this is a good idea as sometimes there are large shopping lists. This makes it so I can find and check off an item easier | ✅ |
| F06 | Feature: add a drag left to delete meals in the meal planning view. Let’s say I have chicken tacos listed for dinner, let me slide left to reveal delete button then slide left more to delete. Exactly the same as shopping list. | ✅ |
| F07 | Feature: when adding a meal for a slot, in the recipe selection dropdown add a default item for leftovers and a default item for eating out. When clicking left overs, let the user type an optional field for which meal leftovers they will eat. For eating out give the user an optional field for which restaurant. Display those values if they exist in the calendar view. | ✅ |
| F08 | Feature: if the user searches for an ingredient, or a store, or a shipping unit and it is not listed, if they hit create new store/ingredient we need to pre populate the name field to what they searched and couldn’t find | ✅ |
| F09, F10 | Feature: add subcategories to the ingredients  where user can break a recipe into different sections. For example chicken and mashed potatoes can be separated into chicken and mashed potatoes groups if the user wants. Also we could have a feature that allows the user to import other recipes into a recipe they are creating. So let’s say mashed potatoes is its own recipe, when creating chicken and mashed potatoes, the user can import the mashed potatoes recipe as a baseline, this will import the ingredients, and directions from mashed potatoes while still allowing the user to fully edit all the items without permanently affecting the mashed potatoes recipe | ✅ |
| F11 | Feature: allow the user to choose what day of the week is the “start day”. This is important for clicking the review shopping needs option. Not all user plan their week Monday-Sunday. I think the best way is to allow the user to drag the week view horizontally so they can choose what day and date is the start of that week. Then when reviewing shopping needs, it’ll review the needs for a week starting at that leftmost day on the calendar. | ✅ |
| F12 | Feature: Apple and android calendar integration. 2 options for this, either have a button that logs the meals to the phone calendar, or even better just have an automatic sync so that all planned meals are automatically synced to the calendar. I would much rather the second option. This would obviously be an optional feature that the user can turn on. | ◐ |
| F13 | Feature: add a notification bubble on the shopping list nav item that appears when there are items in the shopping list. It should show the number of unpurchased items on the list | ✅ |
| F14 | Feature: add themes that the user can choose from in the settings, and also prompt to choose a theme when using the app for the first time. We can start with 3 themes: phone theme (light/dark), the theme that we are using for the site, and the green alternate theme that we discussed. The code for this needs to be reusable and organized. Only focused on changing colors and not have any repeated code for different themes. | ✅ |
| F15 | Feature: role based access/features. I want owners to be able to do everything, however I want the member role users to be restricted and not allowed to access some features. Members should only be able to add items to the shopping list. They can see everything that the owners can see. | ✅ |
| F16 | Major Feature: I want to provide users with a widget they can put on the home screen that has 2 tabs. First tab will show the shopping list, they can quickly check things off here. The second tab shows the week’s view with every meal planned for each day. <br>Since widgets can have small medium and large sized, the small version can just be a number that shows how many items are in the shopping list. “12 items” then the medium and large widgets can actually show the list<br>I’m not sure what the equivalent for android is so we will have to explore that a bit. | ◐ |

### First clarification batch

| ID(s) | Your exact text | Implementation |
| --- | --- | --- |
| B11 | 1. I just checked again and this isn’t happening anymore. I’m not sure why it was happening before but now when I try to edit an item, all the info is prefilled | Watch |
| F15 | 2. Members can also check and uncheck items. Make this the default, but I also want to add a page for owners to decide what members can do. Let the owners see a list of all possible actions and check/uncheck what that user can do. Owners can do everything by default. | ✅ |
| F11 | 3. Let’s have it be independent for each user. Basically, the week view should only affect what the user sees and the default date range for review shopping needs. I don’t remember if I added it on there but we should let the user pick a date range anyway in review shopping needs. That way they can buy groceries for whatever amount of time they want | ✅ |

### Ingredient-section controls batch

| ID(s) | Your exact text | Implementation |
| --- | --- | --- |
| R12 | Put the manage sections blue text to the right of ingredients.<br><br>Instead of add ingredient at the bottom of every section, add a plus sign to the right of the section name <br><br>Leave the main add ingredient text at the bottom as is | ✅ |
| R13 | In the manage sections sheet, the section name is not centered vertically | ✅ |

### Recipe-import presentation batch

| ID(s) | Your exact text | Implementation |
| --- | --- | --- |
| R15 | Once there is not than one section, move the add section text back to the bottom where it was previously. If there are no sections leave top right.<br><br>Get rid of the includes all directions text.<br><br>Get rid of the only in 2 ingredients only for sections. Just 2 ingredients | ✅ |

### Permissions presentation batch

| ID(s) | Your exact text | Implementation |
| --- | --- | --- |
| R17 | Let’s have the checkboxes situated in the far right<br><br>Make the main category titles bigger<br><br>The subcategory titles can be the size of the current titles | ✅ |

### Theme review batch

| ID(s) | Your exact text | Implementation |
| --- | --- | --- |
| R18 | for the choose your look page. Looks good overall.<br><br>Lets move the apricot theme to the top and make it selected by default.  This is going to be the app's main theme. Phone team second, and green third<br><br>Also the name of the apricot theme is not going to be the color list, Its going to be named whatever the final name of the app is. For now you can just say "Meal Planner" as the name. Make a note to replace this placeholder once we have an official name for the app.<br><br>The descriptions can stay the same<br><br>Finally, the plus sign to the right of Dinner in the sample of each color is not centered within its circled. It looks to me like its a bit closer to the bottom of the circle. Make sure its completely centered | ✅ |

### Calendar setup error batch

| ID(s) | Your exact text | Implementation |
| --- | --- | --- |
| F12 | Full access is fine I just wanted to understand it. Keep full access request. | ◐ |
| R19 | Okay im getting some errors with the calendar sync. Here’s what I did:<br><br>First I selected create a meal planner calendar and I see the choose account prompt. I’m not really following this, it’s basically giving me the same list as calendars. The first two attachments are screenshots of the calendar and account dropdowns I see.<br><br>I selected create new meal planner calendar, then I selected the home account. Then I hit enable sync. I got an error message and it did not work<br><br>I then tried selecting the Herrera’s calendar instead of create new and for some new errors I’m attaching as well. | ✅ |

### Calendar actions and refreshing batch

| ID(s) | Your exact text | Implementation |
| --- | --- | --- |
| R20 | Disconnect or change calendar looks like a warning more than an action. Make it a button.<br><br>Same with cancel setup and retry<br><br>Make sure we use buttons when things are actions. I don’t like the text it’s confusing. Check for other actions in this slice that aren’t buttons. | ✅ |
| R22 | Also this page seems to refresh by itself every 30 sec or minute. Is that on purpose? | ✅ |

### Calendar feedback and widget-day batch

| ID(s) | Your exact text | Implementation |
| --- | --- | --- |
| R21 | when working on calendar sync: instead of just showing a white text that spins and says working on calendar sync, do a pop up instead and show the spinner and say working on calendar sync. Then show a success message if it synced properly. It doesnt have to block the rest of the app i guess, just on the profile page. This is only for the first time you set up a calendar sync, not everytime the app opens or updates. | ✅ |
| R22 | If i navigate to meal plan then back to profile, i see that it triggered a calendar sync. We dont need to sync on every interaction, that is a lot of work for no reason. Only sync when app opens, and when actual meal plan data is changed. Basically, only sync if the change is going to affect the calendar entry. | ✅ |
| R20 | The disconnect or change calendar button can still have red text | ✅ |
| R24 | The widget is still showing me Monday, Nov 2 as the current day. But it is wednesday. I see that you can click on each day to change it, but it should default to the current day at midnight, unless the user changes it. | ✅ Overnight recheck |
| X02 | If i decide to keep calendar entries when disconnecting a calendar, and then choose to keep the old entries when I create a new calendar, will i ever be able to delete those kept entries other than doing it manually? I dont see a way to do it | ☐ Future |

### Latest pre-release notes batch

| ID(s) | Your exact text | Implementation |
| --- | --- | --- |
| R27 | Welcome page and login page - the text is clipped at the top. Check all these pages for clipped text | ✅ Recheck entry pages |
| F05 | The new search bar at the top of shopping list is confusing and makes users think they can search and add items on there instead of just searching the shopping list. Maybe we move it down? Or actually show results for items and let user add from there if it’s not listed? | ✅ |
| F17 | Feature: I just thought of a feature where we can let the user have a list of items that are important and that they easily forget to buy each week. Then we can remind them to check and buy those items every week. I’m not sure exactly where this would go or where it belongs but it’s just an idea for now. | ☐ Future idea |

## Next audit workflow

Felipe can report IDs as Pass / Still broken / Could not test, with reproduction
steps or screenshots for failures. Preserve implemented status and add a reopened
issue when needed; do not silently remove earlier reports. Include the device
when reporting results. Update a corresponding slice plan/QA record if scope or
behavior changes. B11 is closed by Felipe’s explicit November 4 retest.
F12/F16 retain Android acceptance separately from iPhone acceptance.

## Source records

- `docs/plans/family-trial-improvements.md` (stable B/F IDs and original intent)
- `docs/plans/family-trial-release.md` and `family-widgets-rollout.md`
- `docs/qa/meal-calendar-sync.md`, `widget-integration.md`, `widget-phone-review.md`
- `docs/qa/shopping-search-and-add.md`, `entry-text-clipping.md`
- `docs/qa/android-family-widget-install.md`
- Recipe sections/import/discard-warning, reachability, permissions and theme
  plans/QA referenced by the inventory.


## November 4 recipe/Catalog review batch (verbatim)

Source text below is historical reporting; the approved B07 keypad trial and
B08 clarification follow it. Current review status is in the rows above and
`recipe-catalog-review-fixes.md`. This batch is local Expo source work, not a new
installed phone release.

> When creating a recipe, and adding an ingredient, in the ingredient details sheet: add the edit arrow on the ingredient card so that the user knows, and can click on the ingredient card. When clicked, this will take the user to the item details page for that item. make sure this item details page is just like the one in  the catalog tab, with back navigation and edit capabilities. This way a user can edit a catalog item if needed, from the recipe creation page.
>
> A note for B07. Is there a way to customize the numpad keyboard and add the fraction symbol? then we can just show the numbers keyboard, with a '.' and a '/'.
>
> B08 is not resolved. I am still having this issue in the current app version
>
> B11 can be marked as resolved
>
> For the edit category page, we need a better way to show that fields are editable. It almost just looks like a details page and the user won't know they can click on the name to edit it. They also have no way to know that they cant change the type from food to household.
>
> When adding a meal to a day: Change it so that if the user clicks on a meal, it automatically adds it. No need to hit add meal
>
> For F08: add this functionality to adding a recipe in the meal plan. If the user searches for a recipe when adding a recipe to a day, and then they hit create recipe, prepopulate the recipe name with what they had searched
>
> Go ahead and make this changes now. Then list them again for me so I can test them one by one once its done

B07 trial approval:

> mhmm okay yeah lets try that. Be ready to revert if it doesnt look good

B08 clarification:

> when I go to select a unit, If i search anything , the keyboard covers the use custom unit button. Is there another use custom unit button somewhere else in the app?


## November 4 follow-up feedback (verbatim)

> 2: i dont like it. Revert to regular keyboard.
> 3: put the use custom unit buttom on top of the keyboard. It should look the exact same as other sheets that have searches, like the add ingredient sheet. I also noticed that this button is styled differently that other similar sheets. Style it the same. The other dont look like buttons necesarily. Make it look the same as the rest.
> 4: No need for the cannot be changed text next to type. Just remove it and leave as it was.
> 5: This looks good but i found another use case. When a meal is in place and you try to replace it for another, you have to choose the new meal and hit save changes. Make it the same as adding: clicking on a new meal saves changes right away
> 6: when I search for a recipe in add meal, the create new recipe is hidden behind the keyboard's autofill suggestions. Move the page up a bit so the button can be clicked without closing the keyboard
>
> Everything else looks great. Make these Edits


## Review-batch acceptance — November 4, 2026

After confirming both B08 actions visible, Felipe reports “okay everything else
checks out.” This accepts the current Recipe/Catalog review batch: regular B07
keyboard, R29 Catalog access/draft retention, R30 Category affordance/short Type
label, R31 immediate add/replacement, R32 Plan search prefill and R33 fixed Create
recipe footer. F08's Plan extension is accepted; this does not replace the wider
original Store/Unit/ingredient origin audit. Unrelated audit rows and Android
acceptance remain unchanged. No merge, push or family-device deployment occurs.


---

## Additional later recipe reports from the conversation (verbatim)

### Plan-origin recipe management bug

> I found a bug.
>
> When adding a meal, if the user creates a new recipe from the meals page:
>
> If the user tries to add a new shopping unit or a new store, the page does not open. However when creating a recipe from the recipes page, this bug does not happen

### Recipe drag, directions and cover batch

> Here’s a few more bugs and additions from this week:
>
> In recipe creation and editing: enable the dragging feature to drag ingredients between sections. I should be able to grab an ingredient, and drag it up or down into a new section. When I hover over the new section, it will be highlighted white to show that’s where it will go.
>
> For adding directions: when a user tries to add a direction, the text box appears but there aren’t any kind of prompts to save the step or anything. Can we put a blue “save” button on the bottom right of the keyboard? It would just close the keyboard I guess?
>
> When trying to change the cover for a recipe, tapping on the use emoji option opens an empty sheet.

### Final follow-up (supersedes the requested direction Save action)

> I don’t like the save button for the directions, revert that change
>
> The drag and drop works most of the time, but sometimes when I’m dragging to the section above, the new section is highlighted white but when I drop it, it cancels and the item stays where it started.
>
> Also let’s make the highlight a little more transparent. Less obvious than the full white

The accepted final implementation is described in the main handoff and `recipe-editor-followups-20261122.md`: directions Save reverted; 15% white tint; release/cancel and floating-observer repair. Felipe accepted it November29, and the isolated native family release contains these changes.
