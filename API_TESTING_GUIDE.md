# API Testing Guide for Postman

## Quick Setup

1. **Import the Collection**: Import `postman-collection.json` into Postman
2. **Set Base URL**: Update the `baseUrl` variable to your server URL (default: `http://localhost:5000/api/v1`)
3. **Start Testing**: Begin with authentication endpoints

## Environment Variables

The collection uses these variables that are automatically set during testing:

- `baseUrl`: Your API base URL
- `accessToken`: JWT access token (auto-set after login/register)
- `refreshToken`: JWT refresh token (auto-set after login/register)
- `userId`: Current user ID (auto-set after login/register)
- `postId`: Last created post ID (auto-set after creating a post)
- `commentId`: Last created comment ID (auto-set after creating a comment)
- `promptId`: Last created AI prompt ID (auto-set after creating a prompt)

## Testing Flow

### 1. Authentication Flow
```
1. Register User → Sets tokens automatically
2. Login User → Updates tokens
3. Get Profile → Verify authentication
4. Change Password → Test password update
5. Refresh Token → Test token refresh
6. Logout → Clear session
```

### 2. User Management Flow
```
1. Update Profile → Test profile updates with file upload
2. Get User by Username → Test user lookup
3. Follow/Unfollow User → Test social connections
4. Get Followers/Following → Test relationship lists
5. Search Users → Test user search functionality
```

### 3. Posts Flow
```
1. Create Post → Test post creation with media upload
2. Get Feed → Test personalized feed
3. Get Post by ID → Test individual post retrieval
4. Update Post → Test post editing
5. Like/Unlike Post → Test post interactions
6. Search Posts → Test post search
7. Delete Post → Test post deletion
```

### 4. Comments Flow
```
1. Create Comment → Test commenting on posts
2. Get Post Comments → Test comment retrieval
3. Delete Comment → Test comment deletion
```

### 5. AI Features Flow
```
1. Create AI Prompt → Test prompt creation
2. Get AI Prompts → Test prompt listing with filters
3. Get AI Prompt by ID → Test individual prompt retrieval
4. Update AI Prompt → Test prompt editing
5. Use AI Prompt → Test AI content generation with prompt
6. Generate AI Content → Test direct AI content generation
7. Get Categories → Test prompt categories
8. Get Popular Prompts → Test popular prompts
9. Delete AI Prompt → Test prompt deletion
```

### 6. Notifications Flow
```
1. Get Notifications → Test notification retrieval
2. Mark as Read → Test marking individual notifications
3. Mark All as Read → Test bulk notification updates
```

## Required Environment Setup

Before testing, ensure you have:

### 1. Database Setup
```bash
# PostgreSQL should be running
# Redis should be running
cd backend
npm run prisma:migrate
npm run seed  # Optional: adds sample data
```

### 2. Environment Variables
Copy `.env.example` to `.env` and configure:

```env
# Required for basic functionality
DATABASE_URL="postgresql://user:password@localhost:5432/social_feed_db"
JWT_SECRET=your_jwt_secret_key
REDIS_URL=redis://localhost:6379

# Required for AI features
OPENAI_API_KEY=your_openai_api_key_here

# Required for file uploads
CLOUDINARY_CLOUD_NAME=your_cloudinary_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret

# Optional for email notifications
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_app_password
```

### 3. Start the Server
```bash
cd backend
npm run dev
```

## API Key Requirements

### OpenAI API Key
- **Required for**: AI content generation, AI prompt usage
- **Get it from**: https://platform.openai.com/api-keys
- **Cost**: Pay-per-use (approximately $0.002 per 1K tokens for GPT-4)
- **Test without**: Skip AI-related endpoints if not available

### Cloudinary Credentials
- **Required for**: File uploads (posts, profile pictures)
- **Get it from**: https://cloudinary.com/console
- **Setup**: Create account → Get Cloud Name, API Key, and API Secret
- **Test without**: Use text-only posts and skip file upload fields

### Redis (Optional but Recommended)
- **Required for**: Caching, rate limiting, session management
- **Setup**: Local Redis server or Redis Cloud
- **Test without**: API will work but with reduced performance

## Testing Tips

### 1. Authentication
- Always start with registration or login
- Tokens are automatically saved and used in subsequent requests
- Test token refresh before tokens expire

### 2. File Uploads
- Use the `files` field in form-data for media uploads
- Supported formats: images (JPEG, PNG, GIF), videos (MP4)
- Maximum file size: 10MB per file
- Maximum files: 5 per request

### 3. Rate Limiting
- Authentication endpoints: 5 requests per 15 minutes
- AI endpoints: 5 requests per minute
- Post creation: 10 requests per minute
- Comments: 20 requests per minute
- General API: 100 requests per 15 minutes

### 4. Error Handling
- All endpoints return consistent error format
- Check response status codes and error messages
- Validation errors include field-specific details

### 5. Pagination
- Most list endpoints support `page` and `limit` parameters
- Default page size is usually 10-20 items
- Maximum page size is typically 50 items

## Common Test Scenarios

### 1. User Registration & Authentication
```json
POST /auth/register
{
  "email": "test@example.com",
  "username": "testuser",
  "password": "Password123!",
  "fullName": "Test User"
}
```

### 2. Create Post with AI-Generated Content
```json
# First generate content
POST /ai/generate
{
  "prompt": "Write a social media post about coding",
  "maxTokens": 150
}

# Then create post with generated content
POST /posts
{
  "content": "[Generated content from AI]",
  "tags": ["coding", "ai"]
}
```

### 3. Social Interactions
```json
# Follow a user
POST /users/2/follow

# Like a post
POST /posts/1/like

# Comment on a post
POST /posts/1/comments
{
  "content": "Great post!"
}
```

## Troubleshooting

### Common Issues

1. **401 Unauthorized**: Check if access token is set and valid
2. **403 Forbidden**: User doesn't have permission for this action
3. **404 Not Found**: Resource doesn't exist or wrong endpoint
4. **429 Too Many Requests**: Rate limit exceeded, wait before retrying
5. **500 Internal Server Error**: Check server logs and environment setup

### Debug Steps

1. Check server is running on correct port
2. Verify environment variables are set
3. Ensure database is connected and migrated
4. Check Redis connection if using caching
5. Verify API keys are valid and have proper permissions

This comprehensive testing guide will help you validate all backend functionality systematically.