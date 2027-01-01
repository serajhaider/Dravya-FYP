"""Run from the repository with backend's Python. No live services required."""
import os
import secrets
from pathlib import Path
import socket
import sys
from tempfile import TemporaryDirectory

from unittest.mock import patch


def main():
    here = Path(__file__).resolve().parent
    backend = here.parents[1] / 'backend'
    os.chdir(backend)
    sys.path.insert(0, str(backend))
    original_connect = socket.socket.connect

    def offline(sock, address):
        # Windows asyncio uses a local socket pair internally.
        if sys._getframe(1).f_code.co_name == '_fallback_socketpair' and address[0] in ('127.0.0.1', '::1'):
            return original_connect(sock, address)
        raise RuntimeError('Networking disabled in the FYP unit suite')

    with TemporaryDirectory(prefix='dravya-review-') as folder, patch.object(socket.socket, 'connect', offline), \
            patch.object(socket.socket, 'connect_ex', side_effect=RuntimeError('Networking disabled')):
        os.environ.update(
            APP_ENV='test', SECRET_KEY=secrets.token_hex(48), DATABASE_URL='sqlite:///' + folder + '/app.db',
            DOFE_READONLY_DATABASE_URL='sqlite:///' + folder + '/refs.db', STORAGE_DIR=folder + '/storage',
            DRAVYA_DEMO_PDF_DIR=str(here / 'practice'), SMTP_HOST='', SMTP_USER='', SMTP_PASSWORD='',
            GOOGLE_CLIENT_ID='', OPENAI_API_KEY='', GEMINI_API_KEY='', DOFE_INTERVIEW_DSN='',
            DOFE_INTERVIEW_TOKEN='', DOFE_RUNNER_KEY='',
        )
        from app.core.config import Settings
        Settings.model_config['env_file'] = None
        from app.db.database import engine, dofe_engine
        import pytest

        if any(e.dialect.name != 'sqlite' for e in (engine, dofe_engine)):
            raise RuntimeError('Expected temporary SQLite engines')
        try:
            return pytest.main(['-q', '-rs', '-p', 'no:cacheprovider', '--tb=short'])
        finally:
            engine.dispose()
            dofe_engine.dispose()


if __name__ == '__main__':
    sys.exit(main())
