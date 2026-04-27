import { describe, it, expect, beforeEach } from 'vitest';
import {
  IMAGE_MODELS,
  getApiBaseRoot,
  getGeminiBaseUrl,
  getOpenAiBaseUrl,
  getOpenAiImagesEndpoint,
  getGeminiGenerateEndpoint,
} from '@/lib/model-router';

describe('model-router', () => {
  beforeEach(() => {
    // 清除测试间环境变量污染
    delete process.env.API_BASE_URL;
    delete process.env.GEMINI_API_KEY;
  });

  it('IMAGE_MODELS contains both gemini-image and gpt-image-2', () => {
    expect(IMAGE_MODELS['gemini-image']).toBeDefined();
    expect(IMAGE_MODELS['gpt-image-2']).toBeDefined();
    expect(IMAGE_MODELS['gemini-image'].provider).toBe('gemini');
    expect(IMAGE_MODELS['gpt-image-2'].provider).toBe('openai');
  });

  it('getApiBaseRoot strips /v1beta and /v1 suffixes', () => {
    process.env.API_BASE_URL = 'https://api.apiyi.com/v1beta';
    expect(getApiBaseRoot()).toBe('https://api.apiyi.com');

    process.env.API_BASE_URL = 'https://api.apiyi.com/v1';
    expect(getApiBaseRoot()).toBe('https://api.apiyi.com');

    process.env.API_BASE_URL = 'https://api.apiyi.com/';
    expect(getApiBaseRoot()).toBe('https://api.apiyi.com');
  });

  it('getGeminiBaseUrl always ends with /v1beta', () => {
    process.env.API_BASE_URL = 'https://api.apiyi.com/v1beta';
    expect(getGeminiBaseUrl()).toBe('https://api.apiyi.com/v1beta');

    process.env.API_BASE_URL = 'https://api.apiyi.com';
    expect(getGeminiBaseUrl()).toBe('https://api.apiyi.com/v1beta');
  });

  it('getOpenAiBaseUrl always ends with /v1', () => {
    process.env.API_BASE_URL = 'https://api.apiyi.com/v1beta';
    expect(getOpenAiBaseUrl()).toBe('https://api.apiyi.com/v1');
  });

  it('getOpenAiImagesEndpoint composes correct URL', () => {
    process.env.API_BASE_URL = 'https://api.apiyi.com/v1beta';
    expect(getOpenAiImagesEndpoint()).toBe('https://api.apiyi.com/v1/images/generations');
  });

  it('getGeminiGenerateEndpoint encodes key in querystring', () => {
    process.env.API_BASE_URL = 'https://api.apiyi.com/v1beta';
    process.env.GEMINI_API_KEY = 'sk-test-123';
    const url = getGeminiGenerateEndpoint('gemini-3.1-flash-image-preview');
    expect(url).toBe('https://api.apiyi.com/v1beta/models/gemini-3.1-flash-image-preview:generateContent?key=sk-test-123');
  });

  it('gpt-image-2 model is named gpt-image-2-all', () => {
    expect(IMAGE_MODELS['gpt-image-2'].modelId).toBe('gpt-image-2-all');
  });
});
