# OhMy CRM Frontend

React-based frontend for the OhMy CRM application. Built with TypeScript, Vite, and served via Nginx.

## Overview

This is the user interface for OhMy CRM - an API-first customer relationship management system with multi-tenant support, JWT authentication, and real-time data visualization.

## Tech Stack

- **Framework**: React 18 with TypeScript
- **Build Tool**: Vite (fast HMR and optimized builds)
- **Styling**: CSS Modules / Tailwind (see src/styles/)
- **HTTP Client**: Native fetch with custom hooks
- **State Management**: React Context + Hooks
- **Routing**: React Router
- **Server**: Nginx (reverse proxy + static file serving)

## Project Structure

```
frontend/
├── src/
│   ├── components/     # Reusable UI components
│   ├── pages/          # Route-level page components
│   ├── hooks/          # Custom React hooks
│   ├── utils/          # Helper functions
│   ├── services/       # API integration layer
│   ├── types/          # TypeScript type definitions
│   ├── styles/         # Global styles and CSS modules
│   └── App.tsx         # Root application component
├── public/             # Static assets
├── nginx.conf          # Nginx configuration for production
├── Dockerfile          # Container build configuration
└── index.html          # HTML entry point
```

## Key Features

- **Dashboard**: Quick stats, recent activities, and Quick Actions (Create Company → Contact → Deal)
- **Contacts**: Full CRUD management with search and filtering
- **Companies**: Account management with related contacts and deals
- **Deals Pipeline**: Kanban-style board with drag-and-drop stage transitions
- **Activities**: Timeline of calls, emails, meetings, tasks, and notes
- **User Management**: Admin interface for user creation and role assignment
- **Responsive Design**: Works on desktop and tablet devices

## Development

### Prerequisites

- Node.js 18+
- npm or pnpm

### Local Development (without Docker)

```bash
# Install dependencies
npm ci

# Start development server
npm run dev
```

The dev server will start at `http://localhost:5173` with hot module replacement.

### Environment Variables

Create a `.env` file in the frontend directory:

```env
VITE_API_URL=http://localhost:3001
VITE_AUTH_URL=http://localhost:4001
```

## Building for Production

```bash
# Build static assets
npm run build

# Output will be in dist/ directory
```

## Docker Deployment

The frontend is containerized with Nginx:

```bash
# Build the image
docker build -t crm-frontend .

# Or use docker-compose from project root
docker compose up -d frontend
```

Nginx configuration:
- Serves static files from `/usr/share/nginx/html`
- Proxies `/api/*` to the API service
- Proxies `/auth/*` to the backend auth service

## Testing

```bash
# Run unit tests
npm test

# Run E2E tests (requires full stack running)
npx playwright test
```

## API Integration

The frontend communicates with:
- **API Service** (`/api/v1/*`): Main CRM data endpoints
- **Auth Service** (`/auth/*`): Authentication and token management

All API requests include the JWT token in the Authorization header:
```
Authorization: Bearer <accessToken>
```

## Authentication Flow

1. User submits credentials to `/auth/login`
2. Backend validates and returns JWT + refresh token
3. Tokens are stored in HTTP-only cookies
4. Frontend uses token for all API requests
5. Token refresh happens automatically via `/auth/refresh`

## Browser Support

- Chrome/Edge (latest 2 versions)
- Firefox (latest 2 versions)
- Safari (latest 2 versions)

## Related Documentation

- [Main Project README](../README.md) - Full setup and deployment guide
- [User Guide](../docs/user-guide.md) - End-user documentation
- [API Documentation](../API_DOCUMENTATION.md) - Backend API reference
