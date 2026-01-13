import 'dotenv/config';
import { v2 as cloudinary } from 'cloudinary';
import { logger } from '../utils/logger';

// Configure Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export interface UploadResult {
  url: string;
  secureUrl: string;
  publicId: string;
  format: string;
  resourceType: string;
  bytes: number;
  width?: number;
  height?: number;
  duration?: number;
}

export const uploadToCloudinary = async (
  file: Express.Multer.File,
  folder: string = 'social-feed'
): Promise<UploadResult> => {
  try {
    return new Promise((resolve, reject) => {
      const uploadOptions = {
        folder,
        resource_type: 'auto' as const,
        quality: 'auto',
        fetch_format: 'auto',
        transformation: [
          {
            width: 1200,
            height: 1200,
            crop: 'limit',
            quality: 'auto:good',
          }
        ],
      };

      cloudinary.uploader.upload_stream(
        uploadOptions,
        (error, result) => {
          if (error) {
            logger.error('Cloudinary upload error:', error);
            reject(new Error('Failed to upload file to Cloudinary'));
          } else if (result) {
            logger.info(`File uploaded to Cloudinary: ${result.secure_url}`);
            resolve({
              url: result.url,
              secureUrl: result.secure_url,
              publicId: result.public_id,
              format: result.format,
              resourceType: result.resource_type,
              bytes: result.bytes,
              width: result.width,
              height: result.height,
              duration: result.duration,
            });
          } else {
            reject(new Error('Upload failed - no result'));
          }
        }
      ).end(file.buffer);
    });
  } catch (error) {
    logger.error('Cloudinary upload error:', error);
    throw new Error('Failed to upload file to Cloudinary');
  }
};

export const uploadMultipleToCloudinary = async (
  files: Express.Multer.File[],
  folder: string = 'social-feed'
): Promise<UploadResult[]> => {
  try {
    const uploadPromises = files.map(file => uploadToCloudinary(file, folder));
    return await Promise.all(uploadPromises);
  } catch (error) {
    logger.error('Multiple Cloudinary upload error:', error);
    throw new Error('Failed to upload files to Cloudinary');
  }
};

export const deleteFromCloudinary = async (publicId: string): Promise<void> => {
  try {
    const result = await cloudinary.uploader.destroy(publicId);
    
    if (result.result === 'ok') {
      logger.info(`File deleted from Cloudinary: ${publicId}`);
    } else {
      logger.warn(`Failed to delete file from Cloudinary: ${publicId}`);
    }
  } catch (error) {
    logger.error('Cloudinary delete error:', error);
    throw new Error('Failed to delete file from Cloudinary');
  }
};

export const generateCloudinaryUrl = (
  publicId: string,
  transformations?: Record<string, any>
): string => {
  return cloudinary.url(publicId, {
    secure: true,
    ...transformations,
  });
};

// Predefined transformations for different use cases
export const getOptimizedImageUrl = (
  publicId: string,
  width?: number,
  height?: number,
  quality: string = 'auto:good'
): string => {
  return cloudinary.url(publicId, {
    secure: true,
    transformation: [
      {
        width,
        height,
        crop: 'fill',
        quality,
        fetch_format: 'auto',
      }
    ],
  });
};

export const getThumbnailUrl = (publicId: string): string => {
  return cloudinary.url(publicId, {
    secure: true,
    transformation: [
      {
        width: 300,
        height: 300,
        crop: 'fill',
        quality: 'auto:good',
        fetch_format: 'auto',
      }
    ],
  });
};

export const getVideoThumbnail = (publicId: string): string => {
  return cloudinary.url(publicId, {
    secure: true,
    resource_type: 'video',
    transformation: [
      {
        width: 300,
        height: 300,
        crop: 'fill',
        quality: 'auto:good',
        format: 'jpg',
      }
    ],
  });
};

export { cloudinary };