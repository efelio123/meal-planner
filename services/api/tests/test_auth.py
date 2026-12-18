import pytest
from fastapi import HTTPException
from httpx2 import ASGITransport, AsyncClient
from starlette.requests import Request

from meal_planner_api import auth
from meal_planner_api.main import app
from meal_planner_api.onboarding import CurrentUser, require_current_user


class FakeState:
    def __init__(self, subject: str | None) -> None:
        self.is_signed_in = subject is not None
        self.payload = {"sub": subject} if subject else None


class FakeClerk:
    def __init__(self, state: FakeState) -> None:
        self.state = state
        self.calls = 0
        self.options: object | None = None

    def authenticate_request(self, request: Request, options: object) -> FakeState:
        self.calls += 1
        self.options = options
        return self.state


def request_with_headers(headers: list[tuple[bytes, bytes]]) -> Request:
    return Request({"type": "http", "method": "GET", "path": "/", "headers": headers})


@pytest.mark.parametrize(
    "headers",
    [[], [(b"authorization", b"Basic value")], [(b"authorization", b"Bearer one"), (b"authorization", b"Bearer two")]],
)
def test_require_identity_rejects_missing_malformed_or_duplicate_bearer_headers(
    monkeypatch: pytest.MonkeyPatch, headers: list[tuple[bytes, bytes]]
) -> None:
    clerk = FakeClerk(FakeState("user_123"))
    monkeypatch.setattr(auth, "get_clerk_client", lambda: clerk)

    with pytest.raises(HTTPException) as error:
        auth.require_identity(request_with_headers(headers))

    assert error.value.status_code == 401
    assert clerk.calls == 0


def test_require_identity_accepts_only_a_verified_clerk_subject(monkeypatch: pytest.MonkeyPatch) -> None:
    settings = auth.ClerkSettings("secret", ["native-client"], None, None)
    clerk = FakeClerk(FakeState("user_123"))
    monkeypatch.setattr(auth, "get_clerk_settings", lambda: settings)
    monkeypatch.setattr(auth, "get_clerk_client", lambda: clerk)

    identity = auth.require_identity(
        request_with_headers([(b"authorization", b"Bearer session-token")])
    )

    assert identity == auth.CurrentIdentity(provider="clerk", subject="user_123")
    assert clerk.calls == 1
    assert clerk.options is not None
    assert clerk.options.authorized_parties == ["native-client"]


def test_require_identity_does_not_invent_authorized_party_when_azp_is_absent(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    settings = auth.ClerkSettings("secret", None, None, None)
    clerk = FakeClerk(FakeState("user_123"))
    monkeypatch.setattr(auth, "get_clerk_settings", lambda: settings)
    monkeypatch.setattr(auth, "get_clerk_client", lambda: clerk)

    identity = auth.require_identity(
        request_with_headers([(b"authorization", b"Bearer session-token")])
    )

    assert identity == auth.CurrentIdentity(provider="clerk", subject="user_123")
    assert clerk.options is not None
    assert clerk.options.authorized_parties is None


@pytest.mark.anyio
async def test_invitation_request_rejects_an_invalid_email() -> None:
    app.dependency_overrides[require_current_user] = lambda: CurrentUser(
        id="user-id", normalized_email="person@example.test", display_name="Person"
    )
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:
            response = await client.post(
                "/v1/households/household-id/invitations", json={"email": "not-an-email"}
            )
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 422


@pytest.mark.anyio
async def test_shopping_list_rejects_malformed_identifiers_before_database_access() -> None:
    app.dependency_overrides[require_current_user] = lambda: CurrentUser(
        id="user-id", normalized_email="person@example.test", display_name="Person"
    )
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:
            responses = [
                await client.get("/v1/households/not-a-uuid/shopping-list"),
                await client.delete("/v1/households/not-a-uuid/shopping-list"),
                await client.post("/v1/households/not-a-uuid/shopping-list/items", json={"catalog_item_id": "00000000-0000-4000-8000-000000000001"}),
                await client.get("/v1/households/00000000-0000-4000-8000-000000000001/shopping-list/items/not-a-uuid"),
                await client.patch(
                    "/v1/households/not-a-uuid/shopping-list/items/not-a-uuid",
                    json={"is_checked": True},
                ),
                await client.delete("/v1/households/not-a-uuid/shopping-list/items/not-a-uuid"),
            ]
    finally:
        app.dependency_overrides.clear()

    assert [response.status_code for response in responses] == [422, 422, 422, 422, 422, 422]


@pytest.mark.anyio
async def test_shopping_list_uses_catalog_identity_and_validates_amount_requests() -> None:
    app.dependency_overrides[require_current_user] = lambda: CurrentUser(
        id="user-id", normalized_email="person@example.test", display_name="Person"
    )
    household_id = "00000000-0000-0000-0000-000000000001"
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:
            missing_catalog_identity = await client.post(
                f"/v1/households/{household_id}/shopping-list/items", json={"amount": "1"}
            )
            too_long_amount = await client.post(
                f"/v1/households/{household_id}/shopping-list/items", json={"catalog_item_id": "00000000-0000-4000-8000-000000000001", "amount": "1" * 81}
            )
            non_boolean_checked = await client.patch(
                f"/v1/households/{household_id}/shopping-list/items/00000000-0000-0000-0000-000000000002",
                json={"is_checked": "true"},
            )
    finally:
        app.dependency_overrides.clear()

    assert missing_catalog_identity.status_code == 422
    assert too_long_amount.status_code == 422
    assert non_boolean_checked.status_code == 422

def test_verified_factor_claims_are_retained_and_wrong_types_fail_closed(monkeypatch):
    settings = auth.ClerkSettings('secret', None, None, None)
    state = FakeState('user_123'); state.payload.update({'sid':'session_123','fva':[0,3]})
    clerk = FakeClerk(state)
    monkeypatch.setattr(auth,'get_clerk_settings',lambda:settings)
    monkeypatch.setattr(auth,'get_clerk_client',lambda:clerk)
    request = request_with_headers([(b'authorization',b'Bearer session-token')])
    identity = auth.require_identity(request)
    assert identity.session_id=='session_123' and identity.factor_verification_age==(0,3)
    state.payload['fva']=[True,'0']
    assert auth.require_identity(request).factor_verification_age is None

@pytest.mark.parametrize('allowed,subject,expected', [('disposable','disposable',True),('disposable','family',False),('','family',False)])
def test_isolated_deletion_server_allows_only_explicit_disposable_subjects(monkeypatch,allowed,subject,expected):
    monkeypatch.setenv('ACCOUNT_DELETION_TEST_SUBJECTS',allowed)
    monkeypatch.setenv('CLERK_SECRET_KEY','sk_test_not_a_real_key')
    monkeypatch.setenv('DATABASE_URL','postgresql+psycopg://test:test@127.0.0.1:55438/meal_planner_account_deletion_trial')
    if expected: auth.require_isolated_test_subject(subject)
    else:
        with pytest.raises(HTTPException) as error: auth.require_isolated_test_subject(subject)
        assert error.value.detail['code']=='TEST_ACCOUNT_REQUIRED'


@pytest.mark.parametrize('variable,value',[('CLERK_SECRET_KEY','sk_live_forbidden'),('DATABASE_URL','postgresql+psycopg://test:test@127.0.0.1:5432/meal_planner_dev')])
def test_isolated_deletion_server_rejects_production_keys_and_wrong_databases(monkeypatch,variable,value):
    monkeypatch.setenv('ACCOUNT_DELETION_TEST_SUBJECTS','disposable')
    monkeypatch.setenv('CLERK_SECRET_KEY','sk_test_not_a_real_key')
    monkeypatch.setenv('DATABASE_URL','postgresql+psycopg://test:test@127.0.0.1:55438/meal_planner_account_deletion_trial')
    monkeypatch.setenv(variable,value)
    with pytest.raises(RuntimeError,match='isolated'): auth.require_isolated_test_subject('disposable')

def test_isolated_test_mode_without_subject_list_denies_all_accounts(monkeypatch):
    monkeypatch.setenv('ACCOUNT_DELETION_TEST_MODE','1')
    monkeypatch.delenv('ACCOUNT_DELETION_TEST_SUBJECTS',raising=False)
    monkeypatch.setenv('CLERK_SECRET_KEY','sk_test_not_a_real_key')
    monkeypatch.setenv('DATABASE_URL','postgresql+psycopg://test:test@127.0.0.1:55438/meal_planner_account_deletion_trial')
    with pytest.raises(HTTPException): auth.require_isolated_test_subject('family')
