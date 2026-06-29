import { getWaitlistCount } from "./_waitlist-db.js"

export default async function handler(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET")
    return response.status(405).json({ error: "Method not allowed" })
  }

  try {
    const count = await getWaitlistCount()
    return response.status(200).json({ count })
  } catch (error) {
    console.error("waitlist-count error", error)
    return response.status(500).json({ error: "Could not load waitlist count" })
  }
}

