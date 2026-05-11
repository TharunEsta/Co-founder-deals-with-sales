import { getDatabase } from "../db/client.js";

export function getFounderMemoryOverview() {
  const db = getDatabase();
  const founder = db
    .prepare(
      "SELECT founder_name, company_name, website, emails_json, phone, services_json FROM founder_profile WHERE id = 1"
    )
    .get() as
    | {
        founder_name: string;
        company_name: string;
        website: string;
        emails_json: string;
        phone: string;
        services_json: string;
      }
    | undefined;

  if (!founder) {
    return null;
  }

  return {
    founderName: founder.founder_name,
    companyName: founder.company_name,
    website: founder.website,
    emails: JSON.parse(founder.emails_json) as string[],
    phone: founder.phone,
    services: JSON.parse(founder.services_json) as string[],
  };
}

