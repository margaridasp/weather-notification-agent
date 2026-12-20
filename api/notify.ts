import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  fetchClassifiedForecast,
  WeatherForecastError
} from "../lib/weather";

export default async function handler(
  request: VercelRequest,
  response: VercelResponse
) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).json({ error: "Method not allowed." });
  }

  try {
    return response.status(200).json(await fetchClassifiedForecast());
  } catch (error) {
    if (error instanceof WeatherForecastError) {
      return response.status(error.statusCode).json({ error: error.message });
    }

    console.error("Unexpected failure in forecast endpoint.", error);
    return response.status(500).json({
      error: "Unable to retrieve the Open-Meteo forecast."
    });
  }
}