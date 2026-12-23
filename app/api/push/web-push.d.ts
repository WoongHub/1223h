declare module "web-push" {
  type Subscription = { endpoint: string; keys: { p256dh: string; auth: string } };
  type Options = {
    TTL?: number;
    urgency?: "very-low" | "low" | "normal" | "high";
    timeout?: number;
    vapidDetails: { subject: string; publicKey: string; privateKey: string };
  };
  export function sendNotification(subscription: Subscription, payload: string, options: Options): Promise<unknown>;
  export class WebPushError extends Error {
    statusCode: number;
  }
}
