import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { buildStopGuide } from "./stop-guide.server";

export const getStopGuide = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ tripId: z.string().uuid(), stopId: z.string().uuid() }).parse(d))
  .handler(({ data }) => buildStopGuide(data.tripId, data.stopId));
