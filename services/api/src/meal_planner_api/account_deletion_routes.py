"""Account routes deliberately bypass local-user provisioning after deletion."""

import os
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictStr

from meal_planner_api import account_deletion as service
from meal_planner_api.auth import CurrentIdentity, require_identity
from meal_planner_api.database import get_engine
from meal_planner_api.onboarding import resolve_current_user

router = APIRouter(prefix="/v1/account", tags=["account"])
Identity = Annotated[CurrentIdentity, Depends(require_identity)]


class Choice(BaseModel):
    model_config = ConfigDict(extra="forbid")
    household_id: UUID
    handoff: StrictBool = False
    successor_membership_id: UUID | None = None
    delete_household_acknowledged: StrictBool = False


class Confirmation(BaseModel):
    model_config = ConfigDict(extra="forbid")
    request_id: UUID
    preview_token: StrictStr = Field(max_length=2048)
    acknowledged: StrictBool
    choices: list[Choice] = Field(max_length=1000)


class StatusRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    receipt: StrictStr = Field(min_length=64, max_length=64, pattern=r"^[a-f0-9]{64}$")


def no_store(response):
    response.headers["Cache-Control"] = "no-store"
    response.headers["Pragma"] = "no-cache"
    response.headers["Referrer-Policy"] = "no-referrer"


def account_user(identity: Identity):
    return resolve_current_user(identity, allow_incomplete=True)


@router.get("/deletion/preview", dependencies=[Depends(account_user)])
def preview(identity: Identity, response: Response):
    no_store(response)
    return service.preview(identity)


@router.post("/deletion")
def confirm(payload: Confirmation, identity: Identity, response: Response):
    no_store(response)
    choices = [row.model_dump(mode="json") for row in payload.choices]
    return service.confirm(
        identity,
        str(payload.request_id),
        payload.preview_token,
        choices,
        payload.acknowledged,
    )


@router.post("/deletion/status")
def deletion_status(payload: StatusRequest, request: Request, response: Response):
    no_store(response)
    with get_engine().begin() as c:
        if not service.schema_ready(c):
            raise service.problem(
                "ACCOUNT_DELETION_UNAVAILABLE",
                "Account deletion is not available on this server yet.",
                503,
            )
        service.limit(
            c, "status-ip", request.client.host if request.client else "unknown", 120
        )
    return service.status(payload.receipt)


class AccountCORSMiddleware:
    """Only the real account endpoints receive the explicit web-origin allowance."""

    def __init__(self, app):
        self.app = app
        origins = [
            value.strip()
            for value in os.environ.get("ACCOUNT_WEB_ORIGINS", "").split(",")
            if value.strip()
        ]
        if "*" in origins:
            raise ValueError("ACCOUNT_WEB_ORIGINS must list explicit origins")
        self.cors = CORSMiddleware(
            app,
            allow_origins=origins,
            allow_credentials=False,
            allow_methods=["GET", "POST", "OPTIONS"],
            allow_headers=["Authorization", "Content-Type"],
        )

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and scope["path"].startswith("/v1/account/"):
            # Even error responses must not be stored or expose auth/account data in caches.
            async def send_private(message):
                if message["type"] == "http.response.start":
                    headers = [
                        (k, v)
                        for k, v in message.get("headers", [])
                        if k.lower() != b"cache-control"
                    ]
                    message = {
                        **message,
                        "headers": [*headers, (b"cache-control", b"no-store")],
                    }
                await send(message)

            await self.cors(scope, receive, send_private)
        else:
            await self.app(scope, receive, send)
