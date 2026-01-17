import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Starting database seed...');

  // Create sample users
  const hashedPassword = await bcrypt.hash('password123', 12);

  const users = await Promise.all([
    prisma.user.create({
      data: {
        email: 'john@example.com',
        username: 'john_doe',
        passwordHash: hashedPassword,
        fullName: 'John Doe',
        bio: 'Software developer and tech enthusiast',
        isVerified: true,
      },
    }),
    prisma.user.create({
      data: {
        email: 'jane@example.com',
        username: 'jane_smith',
        passwordHash: hashedPassword,
        fullName: 'Jane Smith',
        bio: 'Designer and creative professional',
        isVerified: true,
      },
    }),
    prisma.user.create({
      data: {
        email: 'alex@example.com',
        username: 'alex_dev',
        passwordHash: hashedPassword,
        fullName: 'Alex Developer',
        bio: 'Full-stack developer',
        isVerified: false,
      },
    }),
  ]);

  console.log('Created users:', users.map(u => u.username));

  // Create sample posts
  const posts = await Promise.all([
  prisma.post.create({
    data: {
      content: 'Just finished building an amazing new feature! 🚀 #coding #development',
      userId: users[0].id,
      tags: {
        create: [
          { name: 'coding' },
          { name: 'development' },
          { name: 'javascript' },
        ],
      },
    },
  }),
  prisma.post.create({
    data: {
      content: 'Beautiful sunset today! Nature never fails to inspire my designs. 🌅',
      userId: users[1].id,
      tags: {
        create: [
          { name: 'design' },
          { name: 'inspiration' },
          { name: 'nature' },
        ],
      },
    },
  }),
  prisma.post.create({
    data: {
      content: 'Learning React Native and loving it! The possibilities are endless.',
      userId: users[2].id,
      tags: {
        create: [
          { name: 'react' },
          { name: 'mobile' },
          { name: 'learning' },
        ],
      },
    },
  }),
]);


  console.log('Created posts:', posts.length);

  // Create sample AI prompts
  const aiPrompts = await Promise.all([
    prisma.aiPrompt.create({
      data: {
        title: 'Social Media Post Generator',
        prompt: 'Create an engaging social media post about the following topic: {topic}. Make it catchy, include relevant hashtags, and keep it under 200 characters.',
        category: 'Social Media',
        description: 'Generate engaging social media posts for any topic',
        isPublic: true,
        userId: users[0].id,
      },
    }),
    prisma.aiPrompt.create({
      data: {
        title: 'Code Documentation',
        prompt: 'Write clear and comprehensive documentation for this code: {code}. Include purpose, parameters, return values, and usage examples.',
        category: 'Programming',
        description: 'Generate documentation for code snippets',
        isPublic: true,
        userId: users[0].id,
      },
    }),
    prisma.aiPrompt.create({
      data: {
        title: 'Creative Writing Starter',
        prompt: 'Write a creative story beginning based on this prompt: {prompt}. Make it engaging and set up an interesting scenario in 2-3 paragraphs.',
        category: 'Creative Writing',
        description: 'Generate creative story beginnings',
        isPublic: true,
        userId: users[1].id,
      },
    }),
  ]);

  console.log('Created AI prompts:', aiPrompts.length);

  // Create sample follow relationships
  await Promise.all([
    prisma.follow.create({
      data: {
        followerId: users[0].id,
        followingId: users[1].id,
      },
    }),
    prisma.follow.create({
      data: {
        followerId: users[1].id,
        followingId: users[0].id,
      },
    }),
    prisma.follow.create({
      data: {
        followerId: users[2].id,
        followingId: users[0].id,
      },
    }),
  ]);

  console.log('Created follow relationships');

  // Create sample likes and comments
  await Promise.all([
    prisma.like.create({
      data: {
        userId: users[1].id,
        postId: posts[0].id,
      },
    }),
    prisma.like.create({
      data: {
        userId: users[2].id,
        postId: posts[0].id,
      },
    }),
    prisma.comment.create({
      data: {
        content: 'Awesome work! Can you share more details about the implementation?',
        userId: users[1].id,
        postId: posts[0].id,
      },
    }),
    prisma.comment.create({
      data: {
        content: 'This is so inspiring! Love your design aesthetic.',
        userId: users[0].id,
        postId: posts[1].id,
      },
    }),
  ]);

  console.log('Created likes and comments');

  // Update post counts
  await Promise.all([
    prisma.post.update({
      where: { id: posts[0].id },
      data: { likesCount: 2, commentsCount: 1 },
    }),
    prisma.post.update({
      where: { id: posts[1].id },
      data: { likesCount: 0, commentsCount: 1 },
    }),
  ]);

  console.log('Database seed completed successfully!');
}

main()
  .catch((e) => {
    console.error('Error seeding database:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
