export interface GlobalHackathonPlatform {
  id: string;
  name: string;
  tagline: string;
  badge: string;
  color: string;
  baseUrl: string;
}

export const GLOBAL_HACKATHON_PLATFORMS: GlobalHackathonPlatform[] = [
  {
    id: "devpost",
    name: "Devpost",
    tagline: "World's #1 Hackathon Community & Global Challenges",
    badge: "Official Global Partner",
    color: "#003e54",
    baseUrl: "https://devpost.com/hackathons",
  },
  {
    id: "mlh",
    name: "Major League Hacking (MLH)",
    tagline: "The Official Student Hackathon League",
    badge: "Student League",
    color: "#e73427",
    baseUrl: "https://mlh.io/seasons/2026/events",
  },
  {
    id: "unstop",
    name: "Unstop",
    tagline: "Largest Talent & Hackathon Platform in India & APAC",
    badge: "India / APAC Giant",
    color: "#1c4980",
    baseUrl: "https://unstop.com/hackathons",
  },
  {
    id: "devfolio",
    name: "Devfolio",
    tagline: "India's Premier Community Hackathon Portal",
    badge: "Dev Community",
    color: "#3770ff",
    baseUrl: "https://devfolio.co/hackathons",
  },
  {
    id: "ethglobal",
    name: "ETHGlobal",
    tagline: "Leading Web3, Ethereum & Decentralized Ecosystem Hackathons",
    badge: "Web3 & Blockchain",
    color: "#627eea",
    baseUrl: "https://ethglobal.com/events",
  },
  {
    id: "dorahacks",
    name: "DoraHacks",
    tagline: "Global Hacker Movement & Open Source Grant Challenges",
    badge: "Open Grants",
    color: "#ff761c",
    baseUrl: "https://dorahacks.io/hackathon",
  },
  {
    id: "kaggle",
    name: "Kaggle Competitions",
    tagline: "World's Best Data Science, AI & Machine Learning Challenges",
    badge: "AI & Data Science",
    color: "#20beff",
    baseUrl: "https://www.kaggle.com/competitions",
  },
  {
    id: "lablab",
    name: "Lablab.ai",
    tagline: "State-of-the-Art Generative AI & LLM Hackathons",
    badge: "GenAI & LLMs",
    color: "#ff3e00",
    baseUrl: "https://lablab.ai/event",
  },
  {
    id: "hackerearth",
    name: "HackerEarth",
    tagline: "Enterprise & Developer Coding Challenges",
    badge: "Coding Challenges",
    color: "#2a394a",
    baseUrl: "https://www.hackerearth.com/challenges/hackathon/",
  },
  {
    id: "hackclub",
    name: "Hack Club Global",
    tagline: "Global Non-profit Network of High School & College Hackers",
    badge: "Youth & College",
    color: "#ec3750",
    baseUrl: "https://hackathons.hackclub.com/",
  },
  {
    id: "encode",
    name: "Encode Club",
    tagline: "Leading Web3 & AI Education & Hackathon Hub",
    badge: "Web3 & AI",
    color: "#8a2be2",
    baseUrl: "https://www.encode.club/hackathons",
  },
  {
    id: "nasa",
    name: "NASA Space Apps Challenge",
    tagline: "The Largest Annual Global Hackathon by NASA",
    badge: "Space & Science",
    color: "#0b3d91",
    baseUrl: "https://www.spaceappschallenge.org/",
  },
  {
    id: "google_gsoc",
    name: "Google Solution Challenge",
    tagline: "Solve Global UN Goals with Google Technologies",
    badge: "Google Developers",
    color: "#4285f4",
    baseUrl: "https://developers.google.com/community/gdsc-solution-challenge",
  },
  {
    id: "microsoft_cup",
    name: "Microsoft Imagine Cup",
    tagline: "Global Student Technology & Startup Competition",
    badge: "Microsoft Youth",
    color: "#00a4ef",
    baseUrl: "https://imaginecup.microsoft.com/",
  },
  {
    id: "sih",
    name: "Smart India Hackathon (SIH)",
    tagline: "World's Biggest Open Innovation Model for Indian Students",
    badge: "Govt of India",
    color: "#ff9933",
    baseUrl: "https://www.sih.gov.in/",
  },
  {
    id: "junction",
    name: "Junction Europe",
    tagline: "Europe's Leading Hackathon Community & Flagship Event",
    badge: "European Hub",
    color: "#303bf4",
    baseUrl: "https://www.hackjunction.com/",
  },
];

export function buildPlatformSearchUrl(platformId: string, skills?: string[]): string {
  const query = (skills || []).slice(0, 3).join(" ").trim();
  const encoded = encodeURIComponent(query);

  switch (platformId.toLowerCase()) {
    case "devpost":
      return query ? `https://devpost.com/hackathons?search=${encoded}` : "https://devpost.com/hackathons";
    case "unstop":
      return query ? `https://unstop.com/hackathons?searchTerm=${encoded}` : "https://unstop.com/hackathons";
    case "kaggle":
      return query ? `https://www.kaggle.com/competitions?search=${encoded}` : "https://www.kaggle.com/competitions";
    case "hackerearth":
      return query ? `https://www.hackerearth.com/challenges/hackathon/?search=${encoded}` : "https://www.hackerearth.com/challenges/hackathon/";
    case "dorahacks":
      return query ? `https://dorahacks.io/hackathon?keyword=${encoded}` : "https://dorahacks.io/hackathon";
    case "ethglobal":
      return "https://ethglobal.com/events";
    case "lablab":
      return "https://lablab.ai/event";
    case "mlh":
      return "https://mlh.io/seasons/2026/events";
    case "devfolio":
      return "https://devfolio.co/hackathons";
    case "hackclub":
      return "https://hackathons.hackclub.com/";
    case "encode":
      return "https://www.encode.club/hackathons";
    case "nasa":
      return "https://www.spaceappschallenge.org/";
    case "google_gsoc":
      return "https://developers.google.com/community/gdsc-solution-challenge";
    case "microsoft_cup":
      return "https://imaginecup.microsoft.com/";
    case "sih":
      return "https://www.sih.gov.in/";
    case "junction":
      return "https://www.hackjunction.com/";
    default:
      return "https://devpost.com/hackathons";
  }
}
