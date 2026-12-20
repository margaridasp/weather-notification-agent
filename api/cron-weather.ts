import type { VercelRequest, VercelResponse } from "@vercel/node";
import { cert, getApps, initializeApp, type ServiceAccount } from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";
import {
  fetchClassifiedForecast,
  WeatherForecastError
} from "../lib/weather";

function formatForecastDate(date: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC"
  }).format(new Date(`${date}T00:00:00Z`));
}

function getFirebaseMessaging() {
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!serviceAccountJson) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON must be configured.");
  }

  const app =
    getApps()[0] ??
    initializeApp({
      credential: cert(JSON.parse(serviceAccountJson) as ServiceAccount)
    });

  return getMessaging(app);
}

export default async function handler(
  request: VercelRequest,
  response: VercelResponse
) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).json({ error: "Method not allowed." });
  }

  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return response.status(500).json({
      error: "CRON_SECRET must be configured."
    });
  }
  if (request.headers.authorization !== `Bearer ${cronSecret}`) {
    return response.status(401).json({ error: "Unauthorized." });
  }

  try {
    const forecast = await fetchClassifiedForecast();
    const poorDates = forecast
      .filter((day) => day.classification === "Poor")
      .map((day) => day.date);

    if (poorDates.length === 0) {
      return response.status(200).json({ sent: false, poorDates });
    }

    const topic = process.env.FCM_TOPIC;
    if (!topic) {
      throw new Error("FCM_TOPIC must be configured.");
    }

    await getFirebaseMessaging().send({
      topic,
      notification: {
        title: "Poor drying conditions in the next two weeks",
        body: `Poor conditions forecasted for: ${poorDates
          .map(formatForecastDate)
          .join(", ")}.`
      },
      data: { poorDates: JSON.stringify(poorDates) }
    });

    return response.status(200).json({ sent: true, poorDates });
  } catch (error) {
    if (error instanceof WeatherForecastError) {
      return response.status(error.statusCode).json({ error: error.message });
    }

    console.error("Unable to send the weather notification.", error);
    return response.status(500).json({
      error: "Unable to send the weather notification."
    });
  }
}
