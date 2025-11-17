# ChillChat - Discord Clone

A modern Discord-style chat application built with Next.js, FastAPI, and MongoDB. Features real-time messaging, server/channel management, and a desktop Electron app.

## Architecture

- **Frontend**: Next.js 14 + shadcn/ui + Tailwind CSS + Electron
- **Backend**: FastAPI + Motor (async MongoDB) + JWT Authentication + WebSockets
- **Database**: MongoDB
- **Containerization**: Docker (backend + MongoDB only)

## Features

### Backend (FastAPI)
- JWT Authentication (access + refresh tokens)
- REST API for users, servers, channels, messages
- Real-time WebSocket chat (room-based)
- File upload system (local storage)
- Cursor-based pagination for messages
- Rate limiting for message creation
- Async MongoDB with Motor driver

### Frontend (Next.js + Electron)
- Discord-like UI with shadcn/ui components
- Server list sidebar, channel navigation
- Real-time messaging interface
- User presence indicators
- Desktop app with Electron wrapper
- Responsive design with Tailwind CSS

## Project Structure

```
chillchat/
├── backend/                 # FastAPI backend
│   ├── app/
│   │   ├── api/routes/     # API endpoints
│   │   ├── core/           # Configuration
│   │   ├── db/             # Database connection
│   │   ├── models/         # Pydantic models
│   │   ├── utils/          # Auth, pagination, rate limiting
│   │   └── main.py         # FastAPI app
│   ├── tests/              # Pytest tests
│   ├── uploads/            # File storage
│   ├── Dockerfile          # Container config
│   ├── docker-compose.yml  # Backend + MongoDB
│   └── requirements.txt    # Python dependencies
└── frontend/               # Next.js + Electron
    ├── app/                # Next.js 14 app directory
    ├── components/ui/      # shadcn/ui components
    ├── electron/           # Electron main process
    └── package.json        # Node.js dependencies
```

## Quick Start

### Backend Setup

#### Option 1: Docker (Recommended)
```bash
cd backend
cp env.example .env  # Edit with your settings
docker-compose up --build
```

#### Option 2: Local Development
```bash
cd backend
cp env.example .env
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### Frontend Setup

```bash
cd frontend
npm install
npm run dev          # Development (Next.js + Electron)
# OR
npm run build        # Production build
npm run build:electron  # Build desktop app
```

## Environment Configuration

### Backend (.env)
```env
MONGO_URI=mongodb://localhost:27017/chillchat
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
ACCESS_TOKEN_EXPIRE_MINUTES=30
REFRESH_TOKEN_EXPIRE_DAYS=7
FRONTEND_URL=http://localhost:3000
ENVIRONMENT=development
```

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login user
- `POST /api/auth/refresh` - Refresh token
- `GET /api/auth/me` - Get current user

### Servers
- `GET /api/servers` - List user's servers
- `POST /api/servers` - Create server
- `GET /api/servers/{server_id}` - Get server details

### Channels
- `GET /api/servers/{server_id}/channels` - List channels
- `POST /api/servers/{server_id}/channels` - Create channel

### Messages
- `GET /api/channels/{channel_id}/messages` - Get messages (paginated)
- `POST /api/channels/{channel_id}/messages` - Send message

### File Upload
- `POST /api/upload` - Upload file attachment
- `GET /api/upload/files/{filename}` - Serve uploaded file

### WebSocket
- `WS /ws/channels/{channel_id}?token={jwt_token}` - Real-time chat

## Docker Compose Configuration

```yaml
version: '3.8'

services:
  # MongoDB Database
  mongo:
    image: mongo:7.0
    container_name: chillchat_mongo
    restart: unless-stopped
    ports:
      - "27017:27017"
    environment:
      MONGO_INITDB_DATABASE: chillchat
    volumes:
      - mongo_data:/data/db
    healthcheck:
      test: echo 'db.runCommand("ping").ok' | mongosh localhost:27017/test --quiet
      interval: 10s
      timeout: 10s
      retries: 5
      start_period: 40s

  # ChillChat Backend API
  backend:
    build: .
    container_name: chillchat_backend
    restart: unless-stopped
    ports:
      - "8000:8000"
    volumes:
      - .:/app  # Mount source code for development
      - ./uploads:/app/uploads  # Persist uploaded files
    environment:
      MONGO_URI: mongodb://mongo:27017/chillchat
      JWT_SECRET: your-super-secret-jwt-key-change-this-in-production
      ACCESS_TOKEN_EXPIRE_MINUTES: 30
      REFRESH_TOKEN_EXPIRE_DAYS: 7
      FRONTEND_URL: http://localhost:3000
      ENVIRONMENT: development
    depends_on:
      mongo:
        condition: service_healthy
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:8000/health"]
      interval: 30s
      timeout: 10s
      retries: 3

# Named volumes for data persistence
volumes:
  mongo_data:
```

## Database Models

### Users
```
{
  _id: ObjectId,
  username: string,
  email: string,
  password_hash: string,
  created_at: datetime,
  avatar_url: string?
}
```

### Servers
```
{
  _id: ObjectId,
  name: string,
  owner_id: ObjectId,
  members: [ObjectId],
  created_at: datetime
}
```

### Channels
```
{
  _id: ObjectId,
  server_id: ObjectId,
  name: string,
  type: "text" | "voice",
  created_at: datetime
}
```

### Messages
```
{
  _id: ObjectId,
  channel_id: ObjectId,
  author_id: ObjectId,
  content: string,
  attachments: [string],
  created_at: datetime,
  edited_at: datetime?,
  reply_to: ObjectId?
}
```

## Development

### Running Tests
```bash
cd backend
pytest tests/ -v
```

### Building Electron App
```bash
cd frontend
npm run build:electron  # Creates distributable desktop app
```

### API Documentation
Visit `http://localhost:8000/docs` for interactive API documentation (Swagger UI).

### Rate Limiting
- Message creation: 10 messages/minute per IP
- General endpoints: 100 requests/minute per IP

## Production Deployment

1. Update environment variables for production
2. Use Docker Compose for backend deployment
3. Build and distribute Electron app for desktop
4. Configure reverse proxy (nginx) for API
5. Set up MongoDB with proper authentication
6. Use proper JWT secrets and security headers

## License

MIT License - feel free to use this project as a base for your own Discord clone!

---

**Frontend is intentionally NOT included in docker-compose.**

