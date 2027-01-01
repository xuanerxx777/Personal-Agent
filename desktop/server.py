"""Private loopback service for the macOS app. Run by its parent process only."""
import os
from pathlib import Path
import secrets
import sys

import uvicorn
from starlette.requests import Request
from starlette.responses import PlainTextResponse
from starlette.middleware.base import BaseHTTPMiddleware

PORT = 18787


def main():
    os.umask(0o077)
    token = os.environ.pop("BRIEF_LAUNCH_TOKEN")
    parent = os.getppid()
    data = Path.cwd()
    os.environ["DATA_DIR"] = str(data)
    os.environ["BRIEF_MODEL_DIR"] = str(Path(sys._MEIPASS))
    key = data / ".session-key"
    if not key.exists():
        with key.open("x") as out:
            out.write(secrets.token_urlsafe(48))
    os.environ["AUTH_SECRET"] = key.read_text().strip()
    from app.main import app

    async def local_only(request: Request, call_next):
        if request.headers.get("host") != f"127.0.0.1:{PORT}":
            return PlainTextResponse("Invalid origin", 403)
        launch = (request.method == "GET" and request.url.path == "/brief" and
                  request.headers.get("x-brief-launch") == token)
        if not launch and request.cookies.get("brief_desktop") != token:
            return PlainTextResponse("请从 AI 玩意儿桌面应用打开", 403)
        response = await call_next(request)
        if launch:
            response.set_cookie("brief_desktop", token, httponly=True, samesite="strict")
        return response

    private = BaseHTTPMiddleware(app, dispatch=local_only)

    class DesktopServer(uvicorn.Server):
        async def startup(self, sockets=None):
            await super().startup(sockets)
            if self.started:
                print("BRIEF_READY", flush=True)

        async def on_tick(self, counter):
            if os.getppid() != parent:
                return True
            return await super().on_tick(counter)

    config = uvicorn.Config(private, host="127.0.0.1", port=PORT, proxy_headers=False,
                            ws="none", access_log=False, timeout_graceful_shutdown=3)
    DesktopServer(config).run()


if __name__ == "__main__":
    import multiprocessing
    multiprocessing.freeze_support()
    main()
