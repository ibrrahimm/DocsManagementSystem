# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

### Added
- **GitHub MCP Integration**: Automated packaging and push of the local project to a remote GitHub repository.
- **Deployment Configuration**: Added `vercel.json` for frontend deployment on Vercel and `render.yaml` / `Procfile` for backend deployment on Render/Railway.
- **Email Interceptor API**: Implemented provider-based FastAPI email interceptor with Graph, IMAP, and a mock fallback (`api/email.py`).
- **Demo Route**: Added a public `/demo` route in the frontend for showcasing the workflow without login friction.

### Changed
- **BOQ Generator API**: Replaced hardcoded localhost URL with the dynamic `apiUrl` helper in `BOQGenerator.tsx`.
- **Proposal Builder API**: Updated to use dynamic `apiUrl` for proposal merging.
- **Product Library API**: Updated to use dynamic `apiUrl` for document uploads, retrieval, and deletion.
- **Dashboard UI**: Refactored the dashboard (`Home.tsx`) to support real/mock inbound requests from the new FastAPI email sync endpoint.

### Fixed
- **API Connectivity**: Fixed cross-environment API issues by replacing hardcoded `http://localhost:8000` URLs with centralized environment variable configurations.