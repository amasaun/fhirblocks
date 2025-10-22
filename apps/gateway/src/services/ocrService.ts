import { ImageAnnotatorClient } from '@google-cloud/vision';
import { createWorker } from 'tesseract.js';
import pdf from 'pdf-parse';
import logger from '../utils/logger';
import config from '../config';

export interface OCRResult {
  text: string;
  confidence?: number;
  metadata?: {
    pages?: number;
    language?: string;
    [key: string]: any;
  };
}

class OCRService {
  private visionClient: ImageAnnotatorClient | null = null;
  private tesseractWorker: Tesseract.Worker | null = null;

  constructor() {
    // Initialize Google Cloud Vision if credentials are available
    if (config.googleCloudCredentials) {
      try {
        this.visionClient = new ImageAnnotatorClient({
          keyFilename: config.googleCloudCredentials
        });
        logger.info('Google Cloud Vision client initialized');
      } catch (error) {
        logger.warn('Google Cloud Vision initialization failed, falling back to Tesseract', { error });
      }
    }
  }

  /**
   * Extract text from a PDF document
   */
  async extractTextFromPDF(buffer: Buffer): Promise<OCRResult> {
    try {
      const data = await pdf(buffer);
      
      return {
        text: data.text,
        metadata: {
          pages: data.numpages,
          info: data.info,
          metadata: data.metadata
        }
      };
    } catch (error) {
      logger.error('PDF extraction failed', { error });
      throw new Error('Failed to extract text from PDF');
    }
  }

  /**
   * Extract text from an image using Google Cloud Vision or Tesseract
   */
  async extractTextFromImage(buffer: Buffer, mimeType: string): Promise<OCRResult> {
    // Try Google Cloud Vision first if available
    if (this.visionClient) {
      try {
        return await this.extractWithGoogleVision(buffer);
      } catch (error) {
        logger.warn('Google Vision failed, falling back to Tesseract', { error });
      }
    }

    // Fallback to Tesseract.js
    return await this.extractWithTesseract(buffer, mimeType);
  }

  /**
   * Extract text using Google Cloud Vision API
   */
  private async extractWithGoogleVision(buffer: Buffer): Promise<OCRResult> {
    if (!this.visionClient) {
      throw new Error('Google Cloud Vision client not initialized');
    }

    const [result] = await this.visionClient.documentTextDetection({
      image: { content: buffer.toString('base64') }
    });

    const fullTextAnnotation = result.fullTextAnnotation;
    
    if (!fullTextAnnotation || !fullTextAnnotation.text) {
      throw new Error('No text detected in image');
    }

    // Calculate average confidence from pages
    let totalConfidence = 0;
    let blockCount = 0;
    
    if (fullTextAnnotation.pages) {
      for (const page of fullTextAnnotation.pages) {
        if (page.blocks) {
          for (const block of page.blocks) {
            if (block.confidence) {
              totalConfidence += block.confidence;
              blockCount++;
            }
          }
        }
      }
    }

    return {
      text: fullTextAnnotation.text,
      confidence: blockCount > 0 ? totalConfidence / blockCount : undefined,
      metadata: {
        language: fullTextAnnotation.pages?.[0]?.property?.detectedLanguages?.[0]?.languageCode
      }
    };
  }

  /**
   * Extract text using Tesseract.js (local OCR)
   */
  private async extractWithTesseract(buffer: Buffer, mimeType: string): Promise<OCRResult> {
    // Initialize worker if not already done
    if (!this.tesseractWorker) {
      this.tesseractWorker = await createWorker('eng');
    }

    const result = await this.tesseractWorker.recognize(buffer);

    return {
      text: result.data.text,
      confidence: result.data.confidence,
      metadata: {
        language: 'eng'
      }
    };
  }

  /**
   * Main extraction method that routes based on file type
   */
  async extractText(buffer: Buffer, mimeType: string): Promise<OCRResult> {
    logger.info('Starting text extraction', { mimeType, bufferSize: buffer.length });

    try {
      switch (mimeType) {
        case 'application/pdf':
          return await this.extractTextFromPDF(buffer);
        
        case 'image/jpeg':
        case 'image/png':
        case 'image/tiff':
          return await this.extractTextFromImage(buffer, mimeType);
        
        case 'application/json':
        case 'text/plain':
          // For text/JSON files, just return the text content
          return {
            text: buffer.toString('utf-8'),
            confidence: 100
          };
        
        default:
          throw new Error(`Unsupported mime type: ${mimeType}`);
      }
    } catch (error) {
      logger.error('Text extraction failed', { error, mimeType });
      throw error;
    }
  }

  /**
   * Clean up resources
   */
  async cleanup(): Promise<void> {
    if (this.tesseractWorker) {
      await this.tesseractWorker.terminate();
      this.tesseractWorker = null;
    }
  }
}

export const ocrService = new OCRService();