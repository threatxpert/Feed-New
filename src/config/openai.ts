import OpenAI from 'openai';
import { logger } from '../utils/logger';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export interface AiPromptRequest {
  prompt: string;
  context?: string;
  maxTokens?: number;
  temperature?: number;
  model?: string;
}

export interface AiPromptResponse {
  content: string;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export const generateAiContent = async ({
  prompt,
  context = '',
  maxTokens = 1000,
  temperature = 0.7,
  model = process.env.OPENAI_MODEL || 'gpt-4'
}: AiPromptRequest): Promise<AiPromptResponse> => {
  try {
    const systemMessage = `You are a helpful AI assistant for a social media platform. 
    Help users create engaging, appropriate, and creative content. 
    Always maintain a positive and constructive tone.
    ${context ? `Additional context: ${context}` : ''}`;

    const completion = await openai.chat.completions.create({
      model,
      messages: [
        { role: 'system', content: systemMessage },
        { role: 'user', content: prompt }
      ],
      max_tokens: maxTokens,
      temperature,
      presence_penalty: 0.1,
      frequency_penalty: 0.1,
    });

    const content = completion.choices[0]?.message?.content || '';
    const usage = completion.usage;

    logger.info(`AI content generated: ${usage?.total_tokens} tokens used`);

    return {
      content,
      usage: {
        promptTokens: usage?.prompt_tokens || 0,
        completionTokens: usage?.completion_tokens || 0,
        totalTokens: usage?.total_tokens || 0,
      }
    };
  } catch (error) {
    logger.error('OpenAI API error:', error);
    throw new Error('Failed to generate AI content');
  }
};

export { openai };