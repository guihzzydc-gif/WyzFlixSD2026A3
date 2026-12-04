import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getApiAuth } from "@/lib/api-auth";
import { createWatchParty } from "@/lib/party/party-db";
import { z } from "zod";
import { getPlaybackEntitlement, PlaybackEntitlementError } from "@/lib/playback/entitlement";

const createPartySchema = z.object({
  profileId: z.string().optional(),
  profileName: z.string().optional(),
  contentType: z.enum(["movie", "series"]).default("movie"),
  contentId: z.union([z.string(), z.number()]),
  streamId: z.union([z.string(), z.number()]),
  title: z.string().min(1),
  seriesTitle: z.string().nullable().optional(),
  posterPath: z.string().nullable().optional(),
  backdropPath: z.string().nullable().optional(),
  seasonNumber: z.number().nullable().optional(),
  episodeNumber: z.number().nullable().optional(),
  episodeName: z.string().nullable().optional(),
  currentEpisodeId: z.number().nullable().optional(),
  currentTime: z.number().optional().default(0),
  duration: z.number().optional().default(0),
  playbackState: z.enum(["playing", "paused", "buffering"]).default("playing"),
});

export async function POST(request: Request) {
  const auth = await getApiAuth(request);
  if (!auth) {
    return NextResponse.json(
      { success: false, error: "Você precisa estar conectado para criar uma Watch Party." },
      { status: 401 }
    );
  }

  try {
    // A party grants guests playback access, so its host must have an active entitlement.
    await getPlaybackEntitlement(auth.userId);
    const body = await request.json();
    const validated = createPartySchema.parse(body);

    const profileId = auth.profileId || `user_${auth.userId}`;
    const profileName = validated.profileName || auth.name || "Host";

    const result = await createWatchParty({
      userId: auth.userId,
      profileId,
      profileName,
      contentType: validated.contentType,
      contentId: validated.contentId,
      streamId: validated.streamId,
      title: validated.title,
      seriesTitle: validated.seriesTitle,
      posterPath: validated.posterPath,
      backdropPath: validated.backdropPath,
      seasonNumber: validated.seasonNumber,
      episodeNumber: validated.episodeNumber,
      episodeName: validated.episodeName,
      currentEpisodeId: validated.currentEpisodeId,
      currentTime: validated.currentTime,
      duration: validated.duration,
      playbackState: validated.playbackState,
    });

    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          error: result.error,
          activeCount: result.activeCount,
        },
        { status: 429 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        party: result.party,
        partyUrl: `/party/${result.party.partyId}`,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    if (error instanceof PlaybackEntitlementError) {
      return NextResponse.json({ success: false, error: "Assinatura ativa necessaria para criar uma Watch Party." }, { status: 403 });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: "Dados inválidos", details: error.errors },
        { status: 400 }
      );
    }
    const message = "Erro ao criar Watch Party";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
