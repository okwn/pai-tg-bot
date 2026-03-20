import { eventRepository, EventRepository } from '../repositories/event.repository.js';
import { embeddingService } from './embedding.service.js';
import type { Event, EventType, NewEvent } from '@pai/db';

export interface AddEventOptions {
  groupId: number;
  telegramMessageId?: string;
  eventType: EventType;
  title: string;
  description?: string;
  eventDate?: Date;
  deadlineDate?: Date;
  createdBy?: string;
  confidence?: number;
  metadata?: Record<string, unknown>;
}

export interface EventResult {
  id: number;
  eventType: EventType;
  title: string;
  description?: string;
  eventDate?: Date;
  deadlineDate?: Date;
  createdBy?: string;
  confidence: number;
  resolved: boolean;
  resolvedAt?: Date;
  resolvedBy?: string;
  createdAt: Date;
  similarity?: number;
}

export interface EventSearchOptions {
  groupId: number;
  query?: string;
  eventType?: EventType;
  resolved?: boolean;
  fromDate?: Date;
  toDate?: Date;
  limit?: number;
  offset?: number;
}

export class EventService {
  /**
   * Add a new event
   * Queues embedding generation asynchronously
   */
  async addEvent(options: AddEventOptions): Promise<EventResult> {
    const normalizedTitle = this.normalizeText(options.title);
    const normalizedDescription = options.description
      ? this.normalizeText(options.description)
      : null;

    // Create event record
    const event = await eventRepository.create({
      groupId: options.groupId,
      telegramMessageId: options.telegramMessageId,
      eventType: options.eventType,
      title: options.title,
      description: options.description,
      normalizedTitle,
      normalizedDescription,
      eventDate: options.eventDate,
      deadlineDate: options.deadlineDate,
      createdBy: options.createdBy,
      confidence: options.confidence || 50,
      embeddingStatus: 'pending',
      metadata: JSON.stringify(options.metadata || {}),
    });

    // Queue embedding generation asynchronously
    const contentForEmbedding = `${options.title} ${options.description || ''}`.trim();
    const contentHash = embeddingService.getContentHash(contentForEmbedding);
    const embeddingId = await embeddingService.queueEmbedding(
      'event',
      event.id.toString(),
      contentForEmbedding,
      contentHash
    );

    // Update event with embedding job ID
    await eventRepository.update(event.id, {
      embeddingJobId: embeddingId.toString(),
    });

    return this.toEventResult(event);
  }

  /**
   * Get event by ID
   */
  async getEvent(id: number): Promise<EventResult | null> {
    const event = await eventRepository.getById(id);
    if (!event) return null;
    return this.toEventResult(event);
  }

  /**
   * Get last N events for a chat
   */
  async getLastEvents(groupId: number, n = 5): Promise<EventResult[]> {
    const events = await eventRepository.getLastN(groupId, n);
    return events.map(e => this.toEventResult(e));
  }

  /**
   * Get recent events for a chat
   */
  async getRecentEvents(groupId: number, limit = 10): Promise<EventResult[]> {
    const events = await eventRepository.getRecent(groupId, limit);
    return events.map(e => this.toEventResult(e));
  }

  /**
   * Get upcoming events
   */
  async getUpcomingEvents(groupId: number, limit = 10): Promise<EventResult[]> {
    const events = await eventRepository.getUpcoming(groupId, limit);
    return events.map(e => this.toEventResult(e));
  }

  /**
   * Get events by type
   */
  async getEventsByType(groupId: number, eventType: EventType, limit = 50): Promise<EventResult[]> {
    const events = await eventRepository.getByType(groupId, eventType, limit);
    return events.map(e => this.toEventResult(e));
  }

  /**
   * Get unresolved events
   */
  async getUnresolvedEvents(groupId: number, limit = 50): Promise<EventResult[]> {
    const events = await eventRepository.getUnresolved(groupId, limit);
    return events.map(e => this.toEventResult(e));
  }

  /**
   * Search events by keyword
   */
  async searchEvents(options: EventSearchOptions): Promise<EventResult[]> {
    const events = await eventRepository.keywordSearch({
      ...options,
      limit: options.limit || 20,
    });
    return events.map(e => this.toEventResult(e));
  }

  /**
   * Search events semantically
   */
  async semanticSearchEvents(groupId: number, query: string, limit = 10): Promise<EventResult[]> {
    const embedding = await embeddingService.generateEmbedding(query);
    const events = await eventRepository.semanticSearch(groupId, embedding.embedding, limit);
    return events.map(e => this.toEventResult(e, true));
  }

  /**
   * Hybrid search: keyword + semantic
   */
  async hybridSearchEvents(options: EventSearchOptions): Promise<EventResult[]> {
    let queryEmbedding: number[] | undefined;

    if (options.query) {
      const embedding = await embeddingService.generateEmbedding(options.query);
      queryEmbedding = embedding.embedding;
    }

    const events = await eventRepository.hybridSearch(
      { ...options, limit: options.limit || 20 },
      queryEmbedding
    );
    return events.map(e => this.toEventResult(e, !!queryEmbedding));
  }

  /**
   * Resolve an event
   */
  async resolveEvent(id: number, resolvedBy: string): Promise<EventResult | null> {
    const event = await eventRepository.resolve(id, resolvedBy);
    if (!event) return null;
    return this.toEventResult(event);
  }

  /**
   * Unresolve an event
   */
  async unresolveEvent(id: number): Promise<EventResult | null> {
    const event = await eventRepository.unresolve(id);
    if (!event) return null;
    return this.toEventResult(event);
  }

  /**
   * Delete an event
   */
  async deleteEvent(id: number): Promise<boolean> {
    return eventRepository.delete(id);
  }

  /**
   * Count events
   */
  async countEvents(groupId: number, filters?: { eventType?: EventType; resolved?: boolean }): Promise<number> {
    return eventRepository.count({ groupId, ...filters });
  }

  /**
   * Normalize text for search
   */
  private normalizeText(text: string): string {
    return text
      .toLowerCase()
      .replace(/[^\w\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Convert Event to EventResult
   */
  private toEventResult(event: Event, withSimilarity = false): EventResult {
    return {
      id: event.id,
      eventType: event.eventType as EventType,
      title: event.title,
      description: event.description || undefined,
      eventDate: event.eventDate || undefined,
      deadlineDate: event.deadlineDate || undefined,
      createdBy: event.createdBy || undefined,
      confidence: event.confidence || 50,
      resolved: event.resolved,
      resolvedAt: event.resolvedAt || undefined,
      resolvedBy: event.resolvedBy || undefined,
      createdAt: event.createdAt,
      similarity: withSimilarity ? (event as any).similarity : undefined,
    };
  }
}

export const eventService = new EventService();
