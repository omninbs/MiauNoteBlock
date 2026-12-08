"""Process entry point.

The FastAPI application and its plugins live in the server package; this file
keeps the documented ``python app.py`` and ``uvicorn app:app`` commands working.
"""
from server.app import app, main

if __name__ == "__main__":
    main()
