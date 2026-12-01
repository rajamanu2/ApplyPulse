export type JobPlatformCategory =
  | "all"
  | "campus"
  | "india"
  | "big_tech"
  | "global_tech"
  | "remote"
  | "freelance"
  | "ats_salesforce";

export interface JobPlatformMeta {
  id: string;
  label: string;
  category: Exclude<JobPlatformCategory, "all">;
  liveApi?: boolean;
  buildSearchUrl: (keywordEncoded: string, keywordSlug: string) => string;
}

export const JOB_PLATFORM_CATEGORIES: { id: JobPlatformCategory; label: string }[] = [
  { id: "all", label: "All 120+ Websites" },
  { id: "campus", label: "RN Campus Drives" },
  { id: "india", label: "India Tech & MNCs" },
  { id: "big_tech", label: "Big Tech & AI Labs" },
  { id: "global_tech", label: "International, US/UK/EU/UAE & Visa Tech" },
  { id: "remote", label: "Remote First" },
  { id: "freelance", label: "Freelance & Contract" },
  { id: "ats_salesforce", label: "Direct ATS, Salesforce & Big 4" },
];

export const JOB_PLATFORMS: JobPlatformMeta[] = [
  // === TOP 24 FLAGSHIP WEBSITES ACROSS ALL ECOSYSTEMS (SHOWN FIRST IN DEFAULT VIEW) ===
  {
    id: "campus_drive",
    label: "Campus Drives",
    category: "campus",
    buildSearchUrl: (kw) =>
      `https://www.linkedin.com/jobs/search/?keywords=${kw}%20Campus&location=India`,
  },
  {
    id: "linkedin_queue",
    label: "LinkedIn",
    category: "global_tech",
    buildSearchUrl: (kw) =>
      `https://www.linkedin.com/jobs/search/?keywords=${kw}&location=India`,
  },
  {
    id: "naukri_queue",
    label: "Naukri",
    category: "india",
    buildSearchUrl: (_kw, slug) => `https://www.naukri.com/${slug || "software-developer"}-jobs`,
  },
  {
    id: "google_careers",
    label: "Google",
    category: "big_tech",
    buildSearchUrl: (kw) =>
      `https://www.google.com/about/careers/applications/jobs/results/?q=${kw}&location=India`,
  },
  {
    id: "microsoft_careers",
    label: "Microsoft",
    category: "big_tech",
    buildSearchUrl: (kw) =>
      `https://jobs.careers.microsoft.com/global/en/search?q=${kw}&lc=India`,
  },
  {
    id: "amazon_jobs",
    label: "Amazon.jobs",
    category: "big_tech",
    buildSearchUrl: (kw) => `https://www.amazon.jobs/en/search?base_query=${kw}&loc_query=India`,
  },
  {
    id: "stripe_jobs",
    label: "Stripe",
    category: "big_tech",
    liveApi: true,
    buildSearchUrl: (kw) => `https://stripe.com/jobs/search?query=${kw}`,
  },
  {
    id: "anthropic_careers",
    label: "Anthropic",
    category: "big_tech",
    liveApi: true,
    buildSearchUrl: () => `https://www.anthropic.com/careers/jobs`,
  },
  {
    id: "salesforce_careers",
    label: "Salesforce Official",
    category: "ats_salesforce",
    buildSearchUrl: (kw) => `https://careers.salesforce.com/en/jobs/?search=${kw}&country=India`,
  },
  {
    id: "deloitte_sf",
    label: "Deloitte USI",
    category: "ats_salesforce",
    buildSearchUrl: (kw) => `https://apply.deloitte.com/careers/SearchJobs/${kw}`,
  },
  {
    id: "tcs_careers",
    label: "TCS NextStep",
    category: "india",
    buildSearchUrl: (kw) => `https://ibegin.tcs.com/iBegin/jobs/search?keyword=${kw}`,
  },
  {
    id: "infosys_careers",
    label: "Infosys Careers",
    category: "india",
    buildSearchUrl: (kw) => `https://career.infosys.com/joblist?keyword=${kw}`,
  },
  {
    id: "accenture_india",
    label: "Accenture India",
    category: "india",
    buildSearchUrl: (kw) => `https://www.accenture.com/in-en/careers/jobsearch?jk=${kw}`,
  },
  {
    id: "zoho_careers",
    label: "Zoho Careers",
    category: "india",
    buildSearchUrl: () => `https://www.zoho.com/careers/`,
  },
  {
    id: "instahyre",
    label: "Instahyre",
    category: "india",
    buildSearchUrl: (_kw, slug) =>
      `https://www.instahyre.com/${slug || "software-engineering"}-jobs/`,
  },
  {
    id: "hirist",
    label: "Hirist.tech",
    category: "india",
    buildSearchUrl: (_kw, slug) => `https://www.hirist.tech/k/${slug || "software-developer"}-jobs`,
  },
  {
    id: "greenhouse_live",
    label: "Greenhouse ATS",
    category: "ats_salesforce",
    liveApi: true,
    buildSearchUrl: (kw) => `https://my.greenhouse.io/jobs?query=${kw}`,
  },
  {
    id: "ashby_live",
    label: "AshbyHQ ATS",
    category: "ats_salesforce",
    liveApi: true,
    buildSearchUrl: (kw) =>
      `https://www.google.com/search?q=site%3Ajobs.ashbyhq.com+${kw}+%28Remote+OR+India%29`,
  },
  {
    id: "smartrecruiters",
    label: "SmartRecruiters ATS",
    category: "ats_salesforce",
    liveApi: true,
    buildSearchUrl: (kw) => `https://jobs.smartrecruiters.com/?keyword=${kw}`,
  },
  {
    id: "remoteok",
    label: "RemoteOK",
    category: "remote",
    liveApi: true,
    buildSearchUrl: (_kw, slug) => `https://remoteok.com/remote-${slug || "dev"}-jobs`,
  },
  {
    id: "ycombinator",
    label: "YC Startups",
    category: "global_tech",
    liveApi: true,
    buildSearchUrl: (kw) => `https://www.workatastartup.com/jobs?query=${kw}`,
  },
  {
    id: "upwork",
    label: "Upwork",
    category: "freelance",
    buildSearchUrl: (kw) => `https://www.upwork.com/nx/search/jobs/?q=${kw}&sort=recency`,
  },
  {
    id: "turing",
    label: "Turing",
    category: "freelance",
    buildSearchUrl: (_kw, slug) =>
      `https://www.turing.com/jobs/remote-${slug || "software-developer"}-jobs`,
  },
  {
    id: "indeed",
    label: "Indeed",
    category: "global_tech",
    buildSearchUrl: (kw) => `https://in.indeed.com/jobs?q=${kw}&l=India`,
  },

  // === REMAINING RN CAMPUS DRIVES (3) ===
  {
    id: "naukri_campus",
    label: "Naukri Campus",
    category: "campus",
    buildSearchUrl: (_kw, slug) =>
      `https://www.naukri.com/campus/career-guidance/${slug || "fresher-jobs"}`,
  },
  {
    id: "joinsuperset",
    label: "Superset",
    category: "campus",
    buildSearchUrl: () => `https://joinsuperset.com/`,
  },
  {
    id: "cuvette",
    label: "Cuvette",
    category: "campus",
    buildSearchUrl: () => `https://cuvette.tech/`,
  },

  // === REMAINING INDIA TECH PORTALS & TOP IT MNCs (17) ===
  {
    id: "cutshort",
    label: "Cutshort",
    category: "india",
    buildSearchUrl: (_kw, slug) => `https://cutshort.io/jobs/${slug || "software-developer"}-jobs`,
  },
  {
    id: "foundit",
    label: "Foundit / Monster",
    category: "india",
    buildSearchUrl: (kw) => `https://www.foundit.in/srp/results?query=${kw}&locations=India`,
  },
  {
    id: "internshala",
    label: "Internshala",
    category: "india",
    buildSearchUrl: (_kw, slug) =>
      `https://internshala.com/jobs/${slug || "software-development"}-jobs/`,
  },
  {
    id: "unstop",
    label: "Unstop",
    category: "india",
    buildSearchUrl: (kw) => `https://unstop.com/jobs?searchTerm=${kw}`,
  },
  {
    id: "freshersworld",
    label: "Freshersworld",
    category: "india",
    buildSearchUrl: (_kw, slug) =>
      `https://www.freshersworld.com/jobs/jobsearch/${slug || "software-engineer"}-jobs`,
  },
  {
    id: "shine",
    label: "Shine.com",
    category: "india",
    buildSearchUrl: (_kw, slug) => `https://www.shine.com/job-search/${slug || "software"}-jobs`,
  },
  {
    id: "apna",
    label: "Apna",
    category: "india",
    buildSearchUrl: (_kw, slug) => `https://apna.co/jobs/${slug || "software-developer"}-jobs`,
  },
  {
    id: "timesjobs",
    label: "TimesJobs",
    category: "india",
    buildSearchUrl: (kw) =>
      `https://www.timesjobs.com/candidate/job-search.html?searchType=personalizedSearch&from=submit&txtKeywords=${kw}`,
  },
  {
    id: "geektrust",
    label: "Geektrust",
    category: "india",
    buildSearchUrl: () => `https://www.geektrust.com/coding/jobs`,
  },
  {
    id: "hasjob",
    label: "Hasjob",
    category: "india",
    buildSearchUrl: (kw) => `https://hasjob.co/?q=${kw}`,
  },
  {
    id: "ncs_india",
    label: "NCS India Govt",
    category: "india",
    buildSearchUrl: () => `https://www.ncs.gov.in/`,
  },
  {
    id: "wipro_careers",
    label: "Wipro Careers",
    category: "india",
    buildSearchUrl: (kw) => `https://careers.wipro.com/opportunities/jobs?keywords=${kw}`,
  },
  {
    id: "cognizant_careers",
    label: "Cognizant",
    category: "india",
    buildSearchUrl: (kw) =>
      `https://careers.cognizant.com/india-en/jobs/?keyword=${kw}&location=India`,
  },
  {
    id: "capgemini_india",
    label: "Capgemini India",
    category: "india",
    buildSearchUrl: (kw) => `https://www.capgemini.com/in-en/careers/job-search/?search_term=${kw}`,
  },
  {
    id: "tech_mahindra",
    label: "Tech Mahindra",
    category: "india",
    buildSearchUrl: () => `https://careers.techmahindra.com/`,
  },
  {
    id: "hcltech_careers",
    label: "HCLTech",
    category: "india",
    buildSearchUrl: () => `https://www.hcltech.com/careers/Careers-in-india`,
  },
  {
    id: "freshworks_careers",
    label: "Freshworks",
    category: "india",
    buildSearchUrl: () => `https://www.freshworks.com/company/careers/`,
  },

  // === REMAINING BIG TECH & AI LABS (11) ===
  {
    id: "apple_careers",
    label: "Apple",
    category: "big_tech",
    buildSearchUrl: (kw) => `https://jobs.apple.com/en-in/search?search=${kw}&location=india-INDC`,
  },
  {
    id: "meta_careers",
    label: "Meta",
    category: "big_tech",
    buildSearchUrl: (kw) => `https://www.metacareers.com/jobs?q=${kw}`,
  },
  {
    id: "netflix_jobs",
    label: "Netflix",
    category: "big_tech",
    buildSearchUrl: (kw) => `https://explore.jobs.netflix.net/careers?query=${kw}`,
  },
  {
    id: "nvidia_careers",
    label: "NVIDIA",
    category: "big_tech",
    buildSearchUrl: (kw) => `https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite?q=${kw}`,
  },
  {
    id: "openai_careers",
    label: "OpenAI",
    category: "big_tech",
    buildSearchUrl: () => `https://openai.com/careers/search/`,
  },
  {
    id: "gitlab_jobs",
    label: "GitLab",
    category: "big_tech",
    liveApi: true,
    buildSearchUrl: () => `https://about.gitlab.com/jobs/all-jobs/`,
  },
  {
    id: "datadog_jobs",
    label: "Datadog",
    category: "big_tech",
    liveApi: true,
    buildSearchUrl: (kw) => `https://careers.datadoghq.com/all-jobs/?s=${kw}`,
  },
  {
    id: "oracle_cloud",
    label: "Oracle",
    category: "big_tech",
    buildSearchUrl: (kw) =>
      `https://careers.oracle.com/jobs/#en/sites/jobsearch/requisitions?keyword=${kw}&location=India`,
  },
  {
    id: "ibm_careers",
    label: "IBM",
    category: "big_tech",
    buildSearchUrl: (kw) => `https://www.ibm.com/in-en/careers/search?q=${kw}`,
  },
  {
    id: "sap_careers",
    label: "SAP",
    category: "big_tech",
    buildSearchUrl: (kw) => `https://jobs.sap.com/search/?q=${kw}&locationsearch=India`,
  },
  {
    id: "adobe_careers",
    label: "Adobe",
    category: "big_tech",
    buildSearchUrl: (kw) => `https://careers.adobe.com/us/en/search-results?keywords=${kw}`,
  },

  // === REMAINING GLOBAL & VISA TECH (20) ===
  {
    id: "glassdoor",
    label: "Glassdoor",
    category: "global_tech",
    buildSearchUrl: (kw) => `https://www.glassdoor.co.in/Job/jobs.htm?sc.keyword=${kw}`,
  },
  {
    id: "dice",
    label: "Dice Tech",
    category: "global_tech",
    buildSearchUrl: (kw) => `https://www.dice.com/jobs?q=${kw}&filters.isRemote=true`,
  },
  {
    id: "wellfound",
    label: "Wellfound",
    category: "global_tech",
    buildSearchUrl: (_kw, slug) =>
      `https://wellfound.com/role/r/${slug || "software-engineer"}`,
  },
  {
    id: "builtin",
    label: "Built In",
    category: "global_tech",
    buildSearchUrl: (kw) => `https://builtin.com/jobs/remote?search=${kw}`,
  },
  {
    id: "ziprecruiter",
    label: "ZipRecruiter",
    category: "global_tech",
    buildSearchUrl: (kw) => `https://www.ziprecruiter.com/jobs-search?search=${kw}&location=Remote`,
  },
  {
    id: "simplyhired",
    label: "SimplyHired",
    category: "global_tech",
    buildSearchUrl: (kw) => `https://www.simplyhired.co.in/search?q=${kw}&l=India`,
  },
  {
    id: "themuse",
    label: "The Muse",
    category: "global_tech",
    liveApi: true,
    buildSearchUrl: (kw) => `https://www.themuse.com/search?q=${kw}`,
  },
  {
    id: "python_org",
    label: "Python.org",
    category: "global_tech",
    liveApi: true,
    buildSearchUrl: (kw) => `https://www.python.org/jobs/?q=${kw}`,
  },
  {
    id: "stackoverflow_jobs",
    label: "Stack Overflow",
    category: "global_tech",
    buildSearchUrl: (kw) => `https://stackoverflowjobs.com/?q=${kw}`,
  },
  {
    id: "github_careers",
    label: "GitHub Careers",
    category: "global_tech",
    buildSearchUrl: (kw) => `https://www.github.careers/careers-home/jobs?keywords=${kw}`,
  },
  {
    id: "otta_welcome",
    label: "Welcome to the Jungle / Otta",
    category: "global_tech",
    buildSearchUrl: (kw) => `https://www.welcometothejungle.com/en/jobs?query=${kw}`,
  },
  {
    id: "levels_fyi",
    label: "Levels.fyi Jobs",
    category: "global_tech",
    buildSearchUrl: (kw) => `https://www.levels.fyi/jobs?searchText=${kw}`,
  },
  {
    id: "crunchboard",
    label: "TechCrunch Jobs",
    category: "global_tech",
    buildSearchUrl: (kw) => `https://www.crunchboard.com/jobs?q=${kw}`,
  },
  {
    id: "ventureloop",
    label: "VentureLoop VC",
    category: "global_tech",
    buildSearchUrl: (kw) => `https://www.ventureloop.com/ventureloop/job_search.php?kword=${kw}`,
  },
  {
    id: "aijobs_net",
    label: "AIJobs.net",
    category: "global_tech",
    buildSearchUrl: (kw) => `https://aijobs.net/?q=${kw}`,
  },
  {
    id: "analytics_vidhya",
    label: "Analytics Vidhya / Data",
    category: "global_tech",
    buildSearchUrl: () => `https://jobs.analyticsvidhya.com/`,
  },
  {
    id: "relocate_me",
    label: "Relocate.me Visa",
    category: "global_tech",
    buildSearchUrl: (kw) => `https://relocate.me/search?query=${kw}`,
  },
  {
    id: "honeypot_io",
    label: "Honeypot EU",
    category: "global_tech",
    buildSearchUrl: () => `https://www.honeypot.io/`,
  },
  {
    id: "reed_uk",
    label: "Reed UK",
    category: "global_tech",
    buildSearchUrl: (_kw, slug) => `https://www.reed.co.uk/jobs/${slug || "software-developer"}-jobs`,
  },
  {
    id: "totaljobs_uk",
    label: "Totaljobs UK",
    category: "global_tech",
    buildSearchUrl: (_kw, slug) => `https://www.totaljobs.com/jobs/${slug || "software-developer"}`,
  },
  {
    id: "cvlibrary_uk",
    label: "CV-Library UK",
    category: "global_tech",
    buildSearchUrl: (_kw, slug) => `https://www.cv-library.co.uk/${slug || "software-developer"}-jobs`,
  },
  {
    id: "stepstone_de",
    label: "StepStone Germany",
    category: "global_tech",
    buildSearchUrl: (_kw, slug) => `https://www.stepstone.de/jobs/${slug || "software-engineer"}`,
  },
  {
    id: "germantechjobs",
    label: "GermanTechJobs",
    category: "global_tech",
    liveApi: true,
    buildSearchUrl: () => `https://germantechjobs.de/en/jobs`,
  },
  {
    id: "swissdevjobs",
    label: "SwissDevJobs",
    category: "global_tech",
    liveApi: true,
    buildSearchUrl: () => `https://swissdevjobs.ch/en/jobs`,
  },
  {
    id: "eurotechjobs",
    label: "EuroTechJobs",
    category: "global_tech",
    buildSearchUrl: (kw) => `https://www.eurotechjobs.com/job_search/keyword/${kw}`,
  },
  {
    id: "landing_jobs",
    label: "Landing.jobs EU",
    category: "global_tech",
    buildSearchUrl: (kw) => `https://landing.jobs/jobs?q=${kw}`,
  },
  {
    id: "monster_us",
    label: "Monster US",
    category: "global_tech",
    buildSearchUrl: (kw) => `https://www.monster.com/jobs/search?q=${kw}`,
  },
  {
    id: "careerbuilder",
    label: "CareerBuilder",
    category: "global_tech",
    buildSearchUrl: (kw) => `https://www.careerbuilder.com/jobs?keywords=${kw}`,
  },
  {
    id: "jobbank_ca",
    label: "Job Bank Canada",
    category: "global_tech",
    buildSearchUrl: (kw) => `https://www.jobbank.gc.ca/jobsearch/jobsearch?searchstring=${kw}`,
  },
  {
    id: "workopolis_ca",
    label: "Workopolis Canada",
    category: "global_tech",
    buildSearchUrl: (kw) => `https://www.workopolis.com/jobsearch/find-jobs?ak=${kw}`,
  },
  {
    id: "roberthalf",
    label: "Robert Half Global",
    category: "global_tech",
    buildSearchUrl: (kw) => `https://www.roberthalf.com/us/en/jobs/all/${kw}`,
  },
  {
    id: "bayt_mena",
    label: "Bayt.com",
    category: "global_tech",
    buildSearchUrl: (_kw, slug) => `https://www.bayt.com/en/uae/jobs/${slug || "software-engineer"}-jobs/`,
  },
  {
    id: "gulftalent",
    label: "GulfTalent",
    category: "global_tech",
    buildSearchUrl: (kw) => `https://www.gulftalent.com/jobs/search?pos_ref=${kw}`,
  },
  {
    id: "naukrigulf",
    label: "Naukrigulf",
    category: "global_tech",
    buildSearchUrl: (_kw, slug) => `https://www.naukrigulf.com/${slug || "software-developer"}-jobs`,
  },
  {
    id: "mycareersfuture_sg",
    label: "MyCareersFuture SG",
    category: "global_tech",
    buildSearchUrl: (kw) => `https://www.mycareersfuture.gov.sg/search?search=${kw}`,
  },
  {
    id: "jobstreet_apac",
    label: "JobStreet APAC",
    category: "global_tech",
    buildSearchUrl: (_kw, slug) => `https://sg.jobstreet.com/${slug || "software-engineer"}-jobs`,
  },
  {
    id: "japandev",
    label: "Japan Dev",
    category: "global_tech",
    buildSearchUrl: () => `https://japan-dev.com/jobs`,
  },
  {
    id: "tokyodev",
    label: "TokyoDev",
    category: "global_tech",
    buildSearchUrl: () => `https://www.tokyodev.com/jobs`,
  },
  {
    id: "seek_apac",
    label: "SEEK Australia",
    category: "global_tech",
    buildSearchUrl: (_kw, slug) => `https://www.seek.com.au/${slug || "software-engineer"}-jobs`,
  },

  // === REMAINING REMOTE FIRST (14) ===
  {
    id: "remotive",
    label: "Remotive",
    category: "remote",
    liveApi: true,
    buildSearchUrl: (kw) => `https://remotive.com/remote-jobs?query=${kw}`,
  },
  {
    id: "weworkremotely",
    label: "WeWorkRemotely",
    category: "remote",
    liveApi: true,
    buildSearchUrl: (kw) => `https://weworkremotely.com/remote-jobs/search?term=${kw}`,
  },
  {
    id: "himalayas",
    label: "Himalayas",
    category: "remote",
    liveApi: true,
    buildSearchUrl: (kw) => `https://himalayas.app/jobs?q=${kw}`,
  },
  {
    id: "jobicy",
    label: "Jobicy",
    category: "remote",
    liveApi: true,
    buildSearchUrl: (_kw, slug) => `https://jobicy.com/jobs-search/${slug || "developer"}`,
  },
  {
    id: "workingnomads",
    label: "Working Nomads",
    category: "remote",
    liveApi: true,
    buildSearchUrl: (kw) => `https://www.workingnomads.com/jobs?q=${kw}`,
  },
  {
    id: "remote_io",
    label: "Remote.io",
    category: "remote",
    buildSearchUrl: (kw) => `https://www.remote.io/remote-jobs?search=${kw}`,
  },
  {
    id: "arbeitnow",
    label: "Arbeitnow",
    category: "remote",
    liveApi: true,
    buildSearchUrl: (kw) => `https://www.arbeitnow.com/?search=${kw}`,
  },
  {
    id: "dailyremote",
    label: "DailyRemote",
    category: "remote",
    buildSearchUrl: (kw) => `https://dailyremote.com/?search=${kw}`,
  },
  {
    id: "nodesk",
    label: "NoDesk",
    category: "remote",
    buildSearchUrl: (kw) => `https://nodesk.co/remote-jobs/?query=${kw}`,
  },
  {
    id: "justremote",
    label: "JustRemote",
    category: "remote",
    buildSearchUrl: () => `https://justremote.co/remote-developer-jobs`,
  },
  {
    id: "pangian",
    label: "Pangian",
    category: "remote",
    buildSearchUrl: () => `https://pangian.com/job-travel-remote/`,
  },
  {
    id: "dynamite_jobs",
    label: "Dynamite Jobs",
    category: "remote",
    buildSearchUrl: (kw) => `https://dynamitejobs.com/remote-jobs?text=${kw}`,
  },
  {
    id: "remoterocketship",
    label: "Remote Rocketship",
    category: "remote",
    buildSearchUrl: () => `https://www.remoterocketship.com/`,
  },
  {
    id: "fourdayweek",
    label: "4 Day Week",
    category: "remote",
    buildSearchUrl: () => `https://4dayweek.io/remote-jobs`,
  },

  // === REMAINING FREELANCE & CONTRACT (6) ===
  {
    id: "toptal",
    label: "Toptal",
    category: "freelance",
    buildSearchUrl: () => `https://www.toptal.com/freelance-jobs`,
  },
  {
    id: "arc_dev",
    label: "Arc.dev",
    category: "freelance",
    buildSearchUrl: (_kw, slug) => `https://arc.dev/remote-jobs/${slug || "software-engineer"}`,
  },
  {
    id: "freelancer",
    label: "Freelancer",
    category: "freelance",
    buildSearchUrl: (_kw, slug) => `https://www.freelancer.in/jobs/${slug || "software-development"}/`,
  },
  {
    id: "gun_io",
    label: "Gun.io",
    category: "freelance",
    buildSearchUrl: () => `https://gun.io/find-work/`,
  },
  {
    id: "contra",
    label: "Contra",
    category: "freelance",
    buildSearchUrl: () => `https://contra.com/opportunities`,
  },
  {
    id: "peopleperhour",
    label: "PeoplePerHour",
    category: "freelance",
    buildSearchUrl: (kw) => `https://www.peopleperhour.com/freelance-jobs?q=${kw}`,
  },

  // === REMAINING DIRECT ATS, SALESFORCE & BIG 4 (11) ===
  {
    id: "lever_live",
    label: "Lever ATS",
    category: "ats_salesforce",
    buildSearchUrl: (kw) =>
      `https://www.google.com/search?q=site%3Ajobs.lever.co+${kw}+%28India+OR+Remote%29`,
  },
  {
    id: "salesforce_ben",
    label: "Salesforce Ben Jobs",
    category: "ats_salesforce",
    buildSearchUrl: (kw) => `https://www.salesforceben.com/jobs/?search=${kw}`,
  },
  {
    id: "trailblazer_jobs",
    label: "Salesforce Trailblazer",
    category: "ats_salesforce",
    buildSearchUrl: (kw) => `https://careers.salesforce.com/en/jobs/?search=${kw}&country=India`,
  },
  {
    id: "workday_jobs",
    label: "Workday Jobs",
    category: "ats_salesforce",
    buildSearchUrl: (kw) =>
      `https://www.google.com/search?q=site%3Amyworkdayjobs.com+${kw}+India`,
  },
  {
    id: "bamboohr_jobs",
    label: "BambooHR",
    category: "ats_salesforce",
    buildSearchUrl: (kw) =>
      `https://www.google.com/search?q=site%3Abamboohr.com%2Fcareers+${kw}+Remote`,
  },
  {
    id: "zohorecruit",
    label: "Zoho Recruit",
    category: "ats_salesforce",
    buildSearchUrl: (kw) =>
      `https://www.google.com/search?q=site%3Azohorecruit.in+${kw}+India`,
  },
  {
    id: "mason_frank",
    label: "Mason Frank Salesforce",
    category: "ats_salesforce",
    buildSearchUrl: (kw) => `https://www.masonfrank.com/search?query=${kw}`,
  },
  {
    id: "pwc_india",
    label: "PwC Acceleration",
    category: "ats_salesforce",
    buildSearchUrl: (kw) =>
      `https://www.pwc.in/careers/experienced-jobs/results.html?wdcountry=IND&wdjobsite=Global_Experienced_Careers&q=${kw}`,
  },
  {
    id: "ey_gds",
    label: "EY GDS India",
    category: "ats_salesforce",
    buildSearchUrl: (kw) => `https://careers.ey.com/ey/search/?q=${kw}&locationsearch=India`,
  },
  {
    id: "kpmg_india",
    label: "KPMG India",
    category: "ats_salesforce",
    buildSearchUrl: () => `https://kpmg.com/in/en/home/careers.html`,
  },
  {
    id: "servicenow_jobs",
    label: "ServiceNow Careers",
    category: "ats_salesforce",
    buildSearchUrl: (kw) => `https://careers.servicenow.com/jobs?keywords=${kw}&location=India`,
  },
];

const PLATFORM_LABEL_MAP = new Map<string, string>([
  ["all", "All 120+ Websites"],
  ["hr_email", "Direct HR Email"],
  ...JOB_PLATFORMS.map((p): [string, string] => [p.id, p.label]),
]);

export function getPlatformLabel(sourceId: string): string {
  const key = (sourceId || "").trim();
  if (!key) return "Portal";
  const mapped = PLATFORM_LABEL_MAP.get(key);
  if (mapped) return mapped;
  return key
    .replace(/_queue$/i, "")
    .replace(/_live$/i, "")
    .replace(/_careers$/i, "")
    .replace(/_jobs$/i, "")
    .split(/[_-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}
