import { prisma } from '../db/client';
import type { Event, EventAttendee } from '../types';

export const eventsService = {
  /**
   * Transform Prisma event to API Event format
   */
  transformEvent: (prismaEvent: any, userId?: string): Event => {
    const attendeeCount = prismaEvent.attendees?.length || 0;
    const isJoined = userId ? prismaEvent.attendees?.some((a: any) => a.userId === userId) || false : false;

    return {
      id: prismaEvent.id,
      title: prismaEvent.title,
      description: prismaEvent.description,
      location: prismaEvent.location,
      date: prismaEvent.date.toISOString(),
      imageUrl: prismaEvent.imageUrl || undefined,
      organizerId: prismaEvent.organizerId,
      organizerName: prismaEvent.organizer.name,
      attendeeCount,
      maxAttendees: prismaEvent.maxAttendees || undefined,
      isJoined,
      createdAt: prismaEvent.createdAt.toISOString(),
      updatedAt: prismaEvent.updatedAt.toISOString(),
    };
  },

  /**
   * Get all events
   */
  listEvents: async (userId?: string): Promise<Event[]> => {
    const events = await prisma.event.findMany({
      include: {
        organizer: {
          select: {
            id: true,
            name: true,
          },
        },
        attendees: userId
          ? {
              where: {
                userId,
              },
              select: {
                userId: true,
              },
            }
          : true,
      },
      orderBy: {
        date: 'asc',
      },
    });

    return events.map((event) => eventsService.transformEvent(event, userId));
  },

  /**
   * Get event by ID
   */
  getEventById: async (id: string, userId?: string): Promise<Event | null> => {
    const event = await prisma.event.findUnique({
      where: { id },
      include: {
        organizer: {
          select: {
            id: true,
            name: true,
          },
        },
        attendees: userId
          ? {
              where: {
                userId,
              },
              select: {
                userId: true,
              },
            }
          : true,
      },
    });

    if (!event) {
      return null;
    }

    return eventsService.transformEvent(event, userId);
  },

  /**
   * Create event
   */
  createEvent: async (data: {
    title: string;
    description: string;
    location: string;
    date: Date;
    maxAttendees?: number;
    imageUrl?: string;
    organizerId: string;
  }): Promise<Event> => {
    const event = await prisma.event.create({
      data: {
        title: data.title,
        description: data.description,
        location: data.location,
        date: data.date,
        maxAttendees: data.maxAttendees,
        imageUrl: data.imageUrl,
        organizerId: data.organizerId,
      },
      include: {
        organizer: {
          select: {
            id: true,
            name: true,
          },
        },
        attendees: {
          where: {
            userId: data.organizerId,
          },
          select: {
            userId: true,
          },
        },
      },
    });

    // Auto-join organizer to their event
    await prisma.eventAttendee.create({
      data: {
        userId: data.organizerId,
        eventId: event.id,
      },
    });

    return eventsService.transformEvent(event, data.organizerId);
  },

  /**
   * Join event
   */
  joinEvent: async (eventId: string, userId: string): Promise<void> => {
    const event = await prisma.event.findUnique({
      where: { id: eventId },
      include: {
        attendees: true,
      },
    });

    if (!event) {
      throw new Error('Event not found');
    }

    // Check if already joined
    const isAlreadyJoined = event.attendees.some((a) => a.userId === userId);
    if (isAlreadyJoined) {
      return;
    }

    // Check max attendees
    if (event.maxAttendees && event.attendees.length >= event.maxAttendees) {
      throw new Error('Event is full');
    }

    await prisma.eventAttendee.create({
      data: {
        userId,
        eventId,
      },
    });
  },

  /**
   * Leave event
   */
  leaveEvent: async (eventId: string, userId: string): Promise<void> => {
    await prisma.eventAttendee.deleteMany({
      where: {
        eventId,
        userId,
      },
    });
  },

  /**
   * Get event attendees
   */
  getEventAttendees: async (eventId: string): Promise<EventAttendee[]> => {
    const attendees = await prisma.eventAttendee.findMany({
      where: { eventId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: {
        joinedAt: 'asc',
      },
    });

    return attendees.map((attendee) => ({
      userId: attendee.userId,
      name: attendee.user.name,
      avatarUrl: undefined, // TODO: Add avatar support later
      joinedAt: attendee.joinedAt.toISOString(),
    }));
  },
};
