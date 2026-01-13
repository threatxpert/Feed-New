# Social Feed Backend API

A comprehensive backend API for a social media platform with AI-powered content generation features.

## Features

- **User Authentication & Authorization**
  - JWT-based authentication
  - User registration and login
  - Profile management with avatar uploads
  - Email verification support

- **Social Media Features**
  - Create, read, update, delete posts
  - File upload support (images/videos)
  - Like and comment system
  - Follow/unfollow users
  - User feed generation
  - Search functionality

- **AI Integration**
  - OpenAI GPT integration for content generation
  - Custom AI prompt management
  - Public and private prompt sharing
  - Usage tracking and analytics

- **Real-time Features**
  - Notification system
  - WebSocket support (planned)

- **Performance & Security**
  - Redis caching
  - Rate limiting
  - Input validation
  - File upload security
  - CORS configuration
  - Helmet security headers

## Technology Stack

- **Runtime**: Node.js with TypeScript
- **Framework**: Express.js
- **Database**: PostgreSQL with Prisma ORM
- **Cache**: Redis
- **File Storage**: Cloudinary
- **AI**: OpenAI GPT-4
- **Authentication**: JWT
- **Validation**: Zod
- **Logging**: Winston

## Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd backend
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Environment Setup**
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

4. **Database Setup**
   ```bash
   # Generate Prisma client
   npm run prisma:generate
   
   # Run database migrations
   npm run prisma:migrate
   
   # Seed the database (optional)
   npm run seed
   ```

5. **Start the development server**
   ```bash
   npm run dev
   ```

## Environment Variables

```env
# Server Configuration
PORT=5000
NODE_ENV=development
API_VERSION=v1

# Database
DATABASE_URL="postgresql://username:password@localhost:5432/social_feed_db"

# JWT Configuration
JWT_SECRET=your_super_secret_jwt_key_here
JWT_EXPIRES_IN=7d
JWT_REFRESH_SECRET=your_refresh_token_secret_here
JWT_REFRESH_EXPIRES_IN=30d

# Redis Configuration
REDIS_URL=redis://localhost:6379

# Cloudinary Configuration
CLOUDINARY_CLOUD_NAME=your_cloudinary_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret

# OpenAI Configuration
OPENAI_API_KEY=your_openai_api_key_here
OPENAI_MODEL=gpt-4

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100

# File Upload
MAX_FILE_SIZE=10485760
ALLOWED_FILE_TYPES=image/jpeg,image/png,image/gif,video/mp4
```

## API Endpoints

### Authentication
- `POST /api/v1/auth/register` - User registration
- `POST /api/v1/auth/login` - User login
- `POST /api/v1/auth/refresh-token` - Refresh access token
- `POST /api/v1/auth/logout` - User logout
- `GET /api/v1/auth/profile` - Get user profile
- `PATCH /api/v1/auth/change-password` - Change password

### Users  
- `PATCH /api/v1/users/profile` - Update profile
- `GET /api/v1/users/search` - Search users
- `GET /api/v1/users/:username` - Get user by username
- `GET /api/v1/users/:username/posts` - Get user posts
- `GET /api/v1/users/:username/followers` - Get user followers
- `GET /api/v1/users/:username/following` - Get user following
- `POST /api/v1/users/:userId/follow` - Follow user
- `DELETE /api/v1/users/:userId/follow` - Unfollow user

### Posts
- `POST /api/v1/posts` - Create post
- `GET /api/v1/posts/feed` - Get user feed
- `GET /api/v1/posts/search` - Search posts
- `GET /api/v1/posts/:postId` - Get post by ID
- `PATCH /api/v1/posts/:postId` - Update post
- `DELETE /api/v1/posts/:postId` - Delete post
- `POST /api/v1/posts/:postId/like` - Like post
- `DELETE /api/v1/posts/:postId/like` - Unlike post
- `GET /api/v1/posts/:postId/comments` - Get post comments
- `POST /api/v1/posts/:postId/comments` - Create comment
- `DELETE /api/v1/posts/comments/:commentId` - Delete comment

### AI Features
- `POST /api/v1/ai/prompts` - Create AI prompt
- `GET /api/v1/ai/prompts` - Get AI prompts
- `GET /api/v1/ai/prompts/categories` - Get prompt categories
- `GET /api/v1/ai/prompts/popular` - Get popular prompts
- `GET /api/v1/ai/prompts/:promptId` - Get AI prompt by ID
- `PATCH /api/v1/ai/prompts/:promptId` - Update AI prompt
- `DELETE /api/v1/ai/prompts/:promptId` - Delete AI prompt
- `POST /api/v1/ai/generate` - Generate AI content
- `POST /api/v1/ai/prompts/:promptId/use` - Use AI prompt

### Notifications
- `GET /api/v1/notifications` - Get notifications
- `PATCH /api/v1/notifications/:notificationId/read` - Mark as read
- `PATCH /api/v1/notifications/read-all` - Mark all as read

## Database Schema

The database includes the following main entities:
- **Users**: User accounts with profiles
- **Posts**: User-generated content with media
- **Comments**: Post comments
- **Likes**: Post likes
- **Follows**: User follow relationships
- **AiPrompts**: AI prompt templates
- **Notifications**: User notifications

## Security Features

- **Authentication**: JWT tokens with refresh mechanism
- **Authorization**: Role-based access control
- **Rate Limiting**: Request throttling by IP and user
- **Input Validation**: Comprehensive request validation
- **File Upload Security**: Type and size restrictions
- **CORS**: Cross-origin request handling
- **Helmet**: Security headers
- **SQL Injection Prevention**: Prisma ORM protection

## Performance Optimizations

- **Caching**: Redis for frequently accessed data
- **Database Indexing**: Optimized queries
- **Pagination**: Efficient data loading
- **Compression**: Response compression
- **Connection Pooling**: Database connection management

## Cloudinary Integration

The backend uses Cloudinary for media storage and optimization:

- **Automatic Optimization**: Images are automatically optimized for web delivery
- **Transformations**: On-the-fly image resizing and format conversion
- **Video Support**: Full video upload and streaming support
- **CDN Delivery**: Global CDN for fast media delivery
- **Secure URLs**: Secure media URLs with optional transformations

### Cloudinary Features Used:
- Auto-quality and auto-format for optimal delivery
- Image resizing with smart cropping
- Video thumbnail generation
- Secure upload with folder organization
- Automatic cleanup of deleted media

## Development

```bash
# Development mode with hot reload
npm run dev

# Build for production
npm run build

# Start production server
npm start

# Database operations
npm run prisma:generate    # Generate Prisma client
npm run prisma:migrate     # Run migrations
npm run prisma:studio      # Open Prisma Studio
npm run seed              # Seed database with sample data
```

## Testing

```bash
# Run tests (when implemented)
npm test

# Run tests in watch mode
npm run test:watch
```

## Deployment

1. **Build the application**
   ```bash
   npm run build
   ```

2. **Set production environment variables**

3. **Run database migrations**
   ```bash
   npm run prisma:migrate
   ```

4. **Start the production server**
   ```bash
   npm start
   ```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## License

This project is licensed under the MIT License.