import zlib from "node:zlib";

interface SkillDictionaryEntry {
  name: string;
  patterns: RegExp[];
  requiresContext?: RegExp;
}

const SALESFORCE_CONTEXT_RE =
  /(?<![A-Za-z0-9])(?:salesforce|sfdc|apex|lwc|soql|sosl|trailhead|trailblazer|agentforce|visualforce|vlocity|omnistudio|cpq)(?![A-Za-z0-9])/i;

/**
 * 160+ real industry skills across Full-Stack/Frontend, Backend/Systems, Data/AI,
 * Cloud/DevOps/QA, Salesforce/CRM, Mobile, and Business/Core Engineering.
 * Uses strict non-alphanumeric word boundaries so short tokens ("C", "R", "Go",
 * "AI", "ML", "JS", "TS", "QA", "iOS", "Java") never false-match inside words.
 */
const SKILL_DICTIONARY: SkillDictionaryEntry[] = [
  // ── Full-Stack & Frontend (26) ──
  { name: "React", patterns: [/(?<![A-Za-z0-9])react(?:\.js|js)?(?![A-Za-z0-9-])/i] },
  { name: "Next.js", patterns: [/(?<![A-Za-z0-9])next(?:\.js|js)(?![A-Za-z0-9])/i] },
  { name: "Vue", patterns: [/(?<![A-Za-z0-9])vue(?:\.js|js|3)?(?![A-Za-z0-9])/i] },
  { name: "Nuxt.js", patterns: [/(?<![A-Za-z0-9])nuxt(?:\.js|js)?(?![A-Za-z0-9])/i] },
  { name: "Angular", patterns: [/(?<![A-Za-z0-9])angular(?:js)?(?![A-Za-z0-9])/i] },
  { name: "Svelte", patterns: [/(?<![A-Za-z0-9])svelte(?:kit)?(?![A-Za-z0-9])/i] },
  {
    name: "TypeScript",
    patterns: [
      /(?<![A-Za-z0-9])typescript(?![A-Za-z0-9])/i,
      /(?<![A-Za-z0-9.@/])TS(?![A-Za-z0-9+#])/,
    ],
  },
  {
    name: "JavaScript",
    patterns: [
      /(?<![A-Za-z0-9])javascript(?![A-Za-z0-9])/i,
      /(?<![A-Za-z0-9])es6\+?(?![A-Za-z0-9])/i,
      /(?<![A-Za-z0-9.@/])JS(?![A-Za-z0-9+#])/,
    ],
  },
  {
    name: "HTML/CSS",
    patterns: [/(?<![A-Za-z0-9])html5?(?![A-Za-z0-9])/i, /(?<![A-Za-z0-9])css3?(?![A-Za-z0-9])/i],
  },
  { name: "Tailwind CSS", patterns: [/(?<![A-Za-z0-9])tailwind(?:\s*css)?(?![A-Za-z0-9])/i] },
  { name: "Bootstrap", patterns: [/(?<![A-Za-z0-9])bootstrap(?![A-Za-z0-9])/i] },
  { name: "SASS / SCSS", patterns: [/(?<![A-Za-z0-9])(?:sass|scss)(?![A-Za-z0-9])/i] },
  { name: "Material UI", patterns: [/material[- ]ui/i, /(?<![A-Za-z0-9])mui(?![A-Za-z0-9])/i] },
  { name: "Redux", patterns: [/(?<![A-Za-z0-9])redux(?:\s*toolkit)?(?![A-Za-z0-9])/i] },
  { name: "Zustand", patterns: [/(?<![A-Za-z0-9])zustand(?![A-Za-z0-9])/i] },
  { name: "GraphQL", patterns: [/(?<![A-Za-z0-9])graphql(?![A-Za-z0-9])/i] },
  { name: "WebSockets", patterns: [/(?<![A-Za-z0-9])websockets?(?![A-Za-z0-9])/i, /socket\.io/i] },
  { name: "Vite", patterns: [/(?<![A-Za-z0-9])vite(?![A-Za-z0-9])/i] },
  { name: "Webpack", patterns: [/(?<![A-Za-z0-9])webpack(?![A-Za-z0-9])/i] },
  { name: "Jest", patterns: [/(?<![A-Za-z0-9])jest(?![A-Za-z0-9])/i, /(?<![A-Za-z0-9])vitest(?![A-Za-z0-9])/i] },
  { name: "Storybook", patterns: [/(?<![A-Za-z0-9])storybook(?![A-Za-z0-9])/i] },
  { name: "Figma", patterns: [/(?<![A-Za-z0-9])figma(?![A-Za-z0-9])/i] },
  { name: "jQuery", patterns: [/(?<![A-Za-z0-9])jquery(?![A-Za-z0-9])/i] },
  { name: "Three.js", patterns: [/(?<![A-Za-z0-9])three\.js(?![A-Za-z0-9])/i, /(?<![A-Za-z0-9])webgl(?![A-Za-z0-9])/i] },
  { name: "WebRTC", patterns: [/(?<![A-Za-z0-9])webrtc(?![A-Za-z0-9])/i] },
  { name: "UI/UX Design", patterns: [/(?<![A-Za-z0-9])ui\s*\/\s*ux(?![A-Za-z0-9])/i, /wireframing/i] },

  // ── Backend & Systems (28) ──
  { name: "Node.js", patterns: [/(?<![A-Za-z0-9])node(?:\.js|js)(?![A-Za-z0-9])/i] },
  { name: "Express", patterns: [/(?<![A-Za-z0-9])express(?:\.js|js)(?![A-Za-z0-9])/i, /express\s+server/i, /node(?:\.js)?[\s,/&]+express\b/i] },
  { name: "NestJS", patterns: [/(?<![A-Za-z0-9])nest(?:\.js|js)(?![A-Za-z0-9])/i] },
  { name: "Java", patterns: [/(?<![A-Za-z0-9])java(?![A-Za-z0-9]|script)/i, /(?<![A-Za-z0-9])j2ee(?![A-Za-z0-9])/i] },
  { name: "Spring Boot", patterns: [/spring\s*boot/i, /spring\s+mvc/i, /spring\s+security/i] },
  { name: "Hibernate", patterns: [/(?<![A-Za-z0-9])(?:hibernate|jpa)(?![A-Za-z0-9])/i] },
  { name: "Maven", patterns: [/(?<![A-Za-z0-9])(?:maven|gradle)(?![A-Za-z0-9])/i] },
  { name: "Python", patterns: [/(?<![A-Za-z0-9])python3?(?![A-Za-z0-9])/i] },
  { name: "Django", patterns: [/(?<![A-Za-z0-9])django(?![A-Za-z0-9])/i] },
  { name: "FastAPI", patterns: [/(?<![A-Za-z0-9])fastapi(?![A-Za-z0-9])/i] },
  { name: "Flask", patterns: [/(?<![A-Za-z0-9])flask(?![A-Za-z0-9])/i] },
  { name: "C#", patterns: [/(?<![A-Za-z0-9])c#(?![A-Za-z0-9+#])/i] },
  { name: ".NET", patterns: [/(?<![A-Za-z0-9])(?:\.net(?:\s*core)?|asp\.net|dotnet)(?![A-Za-z0-9])/i] },
  {
    name: "Go",
    patterns: [
      /(?<![A-Za-z0-9])golang(?![A-Za-z0-9])/i,
      /(?<![A-Za-z0-9])Go\s+(?:microservices|backend|routines|gin|fiber)/,
    ],
  },
  { name: "Rust", patterns: [/(?<![A-Za-z0-9])rust(?:\s+lang|lang)?(?![A-Za-z0-9])/i] },
  { name: "C++", patterns: [/(?<![A-Za-z0-9])c\+\+(?![A-Za-z0-9+#])/i] },
  {
    name: "C Programming",
    patterns: [/\bC\s+programming\b/i, /\bC\s*\/\s*C\+\+/i],
  },
  { name: "PHP", patterns: [/(?<![A-Za-z0-9])php(?![A-Za-z0-9])/i] },
  { name: "Laravel", patterns: [/(?<![A-Za-z0-9])laravel(?![A-Za-z0-9])/i] },
  { name: "Ruby on Rails", patterns: [/ruby\s+on\s+rails/i, /(?<![A-Za-z0-9])ruby(?![A-Za-z0-9])/i] },
  { name: "Scala", patterns: [/(?<![A-Za-z0-9])scala(?![A-Za-z0-9])/i] },
  { name: "Microservices", patterns: [/(?<![A-Za-z0-9])microservices?(?![A-Za-z0-9])/i] },
  {
    name: "REST API",
    patterns: [/rest(?:ful)?\s*apis?/i, /soap\s*apis?/i, /rest\s*\/\s*soap/i, /api\s+integrations?/i],
  },
  { name: "gRPC", patterns: [/(?<![A-Za-z0-9])grpc(?![A-Za-z0-9])/i, /protobuf/i] },
  { name: "RabbitMQ", patterns: [/(?<![A-Za-z0-9])rabbitmq(?![A-Za-z0-9])/i] },
  { name: "OAuth / JWT", patterns: [/(?<![A-Za-z0-9])(?:oauth2?|jwt)(?![A-Za-z0-9])/i] },
  { name: "Nginx", patterns: [/(?<![A-Za-z0-9])nginx(?![A-Za-z0-9])/i] },
  { name: "Prisma", patterns: [/(?<![A-Za-z0-9])prisma(?![A-Za-z0-9])/i] },

  // ── Data, Databases & AI (36) ──
  {
    name: "SQL",
    patterns: [/(?<![A-Za-z0-9])(?:sql|rdbms|pl\/sql|t-sql)(?![A-Za-z0-9])/i],
  },
  { name: "PostgreSQL", patterns: [/(?<![A-Za-z0-9])postgres(?:ql)?(?![A-Za-z0-9])/i] },
  { name: "MySQL", patterns: [/(?<![A-Za-z0-9])mysql(?![A-Za-z0-9])/i] },
  { name: "SQLite", patterns: [/(?<![A-Za-z0-9])sqlite(?![A-Za-z0-9])/i] },
  { name: "Oracle DB", patterns: [/oracle\s+(?:db|database|\d+g|\d+c|pl\/sql)/i] },
  { name: "MongoDB", patterns: [/(?<![A-Za-z0-9])mongo(?:db)?(?![A-Za-z0-9])/i] },
  { name: "Redis", patterns: [/(?<![A-Za-z0-9])redis(?![A-Za-z0-9])/i] },
  { name: "Cassandra", patterns: [/(?<![A-Za-z0-9])cassandra(?![A-Za-z0-9])/i] },
  { name: "DynamoDB", patterns: [/(?<![A-Za-z0-9])dynamodb(?![A-Za-z0-9])/i] },
  { name: "Elasticsearch", patterns: [/(?<![A-Za-z0-9])elastic\s*search(?![A-Za-z0-9])/i] },
  { name: "Snowflake", patterns: [/(?<![A-Za-z0-9])snowflake(?![A-Za-z0-9])/i] },
  { name: "BigQuery", patterns: [/(?<![A-Za-z0-9])bigquery(?![A-Za-z0-9])/i] },
  { name: "Databricks", patterns: [/(?<![A-Za-z0-9])databricks(?![A-Za-z0-9])/i] },
  { name: "Spark", patterns: [/(?<![A-Za-z0-9])(?:pyspark|apache\s+spark)(?![A-Za-z0-9])/i, /\bSpark\s+SQL\b/] },
  { name: "Hadoop", patterns: [/(?<![A-Za-z0-9])hadoop(?![A-Za-z0-9])/i, /(?<![A-Za-z0-9])hive(?![A-Za-z0-9])/i] },
  { name: "Airflow", patterns: [/(?<![A-Za-z0-9])airflow(?![A-Za-z0-9])/i] },
  { name: "dbt", patterns: [/(?<![A-Za-z0-9])dbt(?![A-Za-z0-9])/i] },
  { name: "Kafka", patterns: [/(?<![A-Za-z0-9])kafka(?![A-Za-z0-9])/i] },
  { name: "ETL", patterns: [/(?<![A-Za-z0-9])etl(?![A-Za-z0-9])/i, /data\s+pipelines?/i] },
  { name: "Pandas", patterns: [/(?<![A-Za-z0-9])pandas(?![A-Za-z0-9])/i] },
  { name: "NumPy", patterns: [/(?<![A-Za-z0-9])numpy(?![A-Za-z0-9])/i] },
  { name: "Scikit-Learn", patterns: [/scikit[- ]learn/i, /(?<![A-Za-z0-9])sklearn(?![A-Za-z0-9])/i] },
  {
    name: "Machine Learning",
    patterns: [/machine\s+learning/i, /(?<![A-Za-z0-9.@/])ML(?![A-Za-z0-9+#])/],
  },
  { name: "Deep Learning", patterns: [/deep\s+learning/i, /neural\s+networks?/i] },
  { name: "PyTorch", patterns: [/(?<![A-Za-z0-9])pytorch(?![A-Za-z0-9])/i] },
  { name: "TensorFlow", patterns: [/(?<![A-Za-z0-9])tensorflow(?![A-Za-z0-9])/i, /(?<![A-Za-z0-9])keras(?![A-Za-z0-9])/i] },
  { name: "NLP", patterns: [/(?<![A-Za-z0-9])NLP(?![A-Za-z0-9])/, /natural\s+language\s+processing/i] },
  { name: "Computer Vision", patterns: [/computer\s+vision/i, /(?<![A-Za-z0-9])opencv(?![A-Za-z0-9])/i] },
  {
    name: "LLM / GenAI",
    patterns: [
      /(?<![A-Za-z0-9])(?:llms?|genai|langchain|llamaindex|openai\s+api)(?![A-Za-z0-9])/i,
      /generative\s+ai/i,
      /\bRAG\s+pipelines?\b/i,
    ],
  },
  { name: "Power BI", patterns: [/power\s*bi/i, /(?<![A-Za-z0-9])DAX(?![A-Za-z0-9])/] },
  { name: "Tableau", patterns: [/(?<![A-Za-z0-9])tableau(?![A-Za-z0-9])/i] },
  { name: "Looker", patterns: [/(?<![A-Za-z0-9])looker(?![A-Za-z0-9])/i] },
  { name: "Excel", patterns: [/(?<![A-Za-z0-9])excel(?![A-Za-z0-9])/i, /pivot\s+tables?/i] },
  { name: "R Programming", patterns: [/\bR\s+(?:programming|studio|statistical)/i, /(?<![A-Za-z0-9])rstudio(?![A-Za-z0-9])/i] },
  { name: "Data Analysis", patterns: [/data\s+analy(?:sis|tics)/i, /exploratory\s+data/i] },
  { name: "Statistics", patterns: [/statistical\s+modeling/i, /hypothesis\s+testing/i, /a\/b\s+testing/i] },

  // ── Cloud, DevOps & QA (26) ──
  { name: "AWS", patterns: [/(?<![A-Za-z0-9])aws(?![A-Za-z0-9])/i, /amazon\s+web\s+services/i] },
  { name: "Azure", patterns: [/(?<![A-Za-z0-9])azure(?![A-Za-z0-9])/i] },
  { name: "GCP", patterns: [/(?<![A-Za-z0-9])gcp(?![A-Za-z0-9])/i, /google\s+cloud/i] },
  { name: "Docker", patterns: [/(?<![A-Za-z0-9])docker(?![A-Za-z0-9])/i] },
  { name: "Kubernetes", patterns: [/(?<![A-Za-z0-9])(?:kubernetes|k8s)(?![A-Za-z0-9])/i] },
  { name: "Terraform", patterns: [/(?<![A-Za-z0-9])terraform(?![A-Za-z0-9])/i] },
  { name: "Ansible", patterns: [/(?<![A-Za-z0-9])ansible(?![A-Za-z0-9])/i] },
  { name: "Jenkins", patterns: [/(?<![A-Za-z0-9])jenkins(?![A-Za-z0-9])/i] },
  { name: "GitHub Actions", patterns: [/github\s+actions/i] },
  { name: "GitLab CI", patterns: [/gitlab\s+ci/i] },
  { name: "CI/CD", patterns: [/ci\s*\/\s*cd/i, /ci-cd/i, /continuous\s+integration/i] },
  { name: "DevOps", patterns: [/(?<![A-Za-z0-9])devops(?![A-Za-z0-9])/i] },
  { name: "Linux", patterns: [/(?<![A-Za-z0-9])(?:linux|ubuntu|rhel|centos)(?![A-Za-z0-9])/i] },
  { name: "Bash / Shell", patterns: [/(?<![A-Za-z0-9])(?:bash|shell\s+script(?:ing)?)(?![A-Za-z0-9])/i] },
  { name: "Prometheus", patterns: [/(?<![A-Za-z0-9])prometheus(?![A-Za-z0-9])/i] },
  { name: "Grafana", patterns: [/(?<![A-Za-z0-9])grafana(?![A-Za-z0-9])/i] },
  { name: "Git", patterns: [/(?<![A-Za-z0-9])(?:git|github|gitlab|bitbucket)(?![A-Za-z0-9])/i] },
  { name: "Selenium", patterns: [/(?<![A-Za-z0-9])selenium(?![A-Za-z0-9])/i] },
  { name: "Playwright", patterns: [/(?<![A-Za-z0-9])playwright(?![A-Za-z0-9])/i] },
  { name: "Cypress", patterns: [/(?<![A-Za-z0-9])cypress(?![A-Za-z0-9])/i] },
  { name: "JUnit", patterns: [/(?<![A-Za-z0-9])(?:junit|testng|mockito)(?![A-Za-z0-9])/i] },
  { name: "Pytest", patterns: [/(?<![A-Za-z0-9])pytest(?![A-Za-z0-9])/i] },
  { name: "Postman", patterns: [/(?<![A-Za-z0-9])postman(?![A-Za-z0-9])/i] },
  { name: "Appium", patterns: [/(?<![A-Za-z0-9])appium(?![A-Za-z0-9])/i] },
  {
    name: "Testing / QA",
    patterns: [
      /automation\s+testing/i,
      /quality\s+assurance/i,
      /manual\s+testing/i,
      /(?<![A-Za-z0-9])SDET(?![A-Za-z0-9])/,
      /\bQA\s+(?:engineer|testing|automation)\b/i,
    ],
  },
  { name: "Cybersecurity", patterns: [/cyber\s*security/i, /owasp/i, /penetration\s+testing/i, /\bVAPT\b/] },

  // ── Salesforce & Enterprise CRM (18) — strict context so non-Salesforce resumes never false-match ──
  { name: "Salesforce", patterns: [/(?<![A-Za-z0-9])(?:salesforce|sfdc)(?![A-Za-z0-9])/i] },
  {
    name: "Salesforce Admin",
    patterns: [/salesforce\s*(?:certified\s*)?admin(?:istrator)?/i, /sfdc\s*admin/i],
  },
  { name: "Apex", patterns: [/(?<![A-Za-z0-9])apex(?![A-Za-z0-9])/i], requiresContext: SALESFORCE_CONTEXT_RE },
  {
    name: "LWC",
    patterns: [/(?<![A-Za-z0-9])lwc(?![A-Za-z0-9])/i, /lightning\s+web\s+components?/i],
  },
  { name: "Visualforce", patterns: [/(?<![A-Za-z0-9])visualforce(?![A-Za-z0-9])/i, /aura\s+components?/i] },
  { name: "SOQL", patterns: [/(?<![A-Za-z0-9])(?:soql|sosl)(?![A-Za-z0-9])/i] },
  {
    name: "Flows",
    patterns: [
      /salesforce\s+flows?/i,
      /record[- ]triggered\s+flows?/i,
      /screen\s+flows?/i,
      /process\s+builder/i,
      /(?<![A-Za-z0-9])flows(?![A-Za-z0-9])/i,
    ],
    requiresContext: SALESFORCE_CONTEXT_RE,
  },
  {
    name: "Field Service Lightning (FSL)",
    patterns: [/field\s+service\s+lightning/i, /(?<![A-Za-z0-9])fsl(?![A-Za-z0-9])/i],
    requiresContext: SALESFORCE_CONTEXT_RE,
  },
  { name: "Sales Cloud", patterns: [/sales\s+cloud/i] },
  { name: "Service Cloud", patterns: [/service\s+cloud/i] },
  { name: "Experience Cloud", patterns: [/experience\s+cloud/i, /community\s+cloud/i] },
  { name: "Salesforce CPQ", patterns: [/salesforce\s+cpq/i, /\bcpq\b/i], requiresContext: SALESFORCE_CONTEXT_RE },
  { name: "MuleSoft", patterns: [/(?<![A-Za-z0-9])mulesoft(?![A-Za-z0-9])/i] },
  { name: "Copado", patterns: [/(?<![A-Za-z0-9])(?:copado|gearset|sfdx)(?![A-Za-z0-9])/i] },
  { name: "Data Loader", patterns: [/data\s+loader/i], requiresContext: SALESFORCE_CONTEXT_RE },
  {
    name: "Agentforce / AI",
    patterns: [/(?<![A-Za-z0-9])agentforce(?![A-Za-z0-9])/i, /einstein\s+(?:ai|gpt|copilot)/i],
  },
  { name: "ServiceNow", patterns: [/(?<![A-Za-z0-9])servicenow(?![A-Za-z0-9])/i] },
  { name: "SAP", patterns: [/(?<![A-Za-z0-9])SAP\s+(?:ABAP|HANA|FICO|MM|SD|BTP)(?![A-Za-z0-9])/i] },

  // ── Mobile Development (10) ──
  { name: "React Native", patterns: [/react\s+native/i] },
  { name: "Flutter", patterns: [/(?<![A-Za-z0-9])flutter(?![A-Za-z0-9])/i] },
  { name: "Dart", patterns: [/(?<![A-Za-z0-9])dart(?![A-Za-z0-9])/i] },
  { name: "Kotlin", patterns: [/(?<![A-Za-z0-9])kotlin(?![A-Za-z0-9])/i] },
  { name: "Swift", patterns: [/(?<![A-Za-z0-9])swift(?:ui)?(?![A-Za-z0-9])/i] },
  { name: "Android", patterns: [/android\s+(?:sdk|studio|development|app|jetpack)/i, /(?<![A-Za-z0-9])android(?![A-Za-z0-9])/i] },
  { name: "iOS", patterns: [/(?<![A-Za-z0-9])iOS(?![A-Za-z0-9])/, /xcode/i] },
  { name: "Jetpack Compose", patterns: [/jetpack\s+compose/i] },
  { name: "Firebase", patterns: [/(?<![A-Za-z0-9])firebase(?![A-Za-z0-9])/i] },
  { name: "Supabase", patterns: [/(?<![A-Za-z0-9])supabase(?![A-Za-z0-9])/i] },

  // ── Business, Domain & Core Engineering (20) ──
  { name: "Product Management", patterns: [/product\s+management/i, /product\s+roadmap/i, /\bPRD\b/] },
  { name: "Project Management", patterns: [/project\s+management/i, /(?<![A-Za-z0-9])PMP(?![A-Za-z0-9])/] },
  { name: "Business Analysis", patterns: [/business\s+analy(?:sis|st)/i, /\bBRD\b/, /stakeholder\s+management/i] },
  { name: "Agile / Scrum", patterns: [/(?<![A-Za-z0-9])(?:agile|scrum)(?![A-Za-z0-9])/i] },
  { name: "JIRA", patterns: [/(?<![A-Za-z0-9])jira(?![A-Za-z0-9])/i] },
  { name: "System Design", patterns: [/system\s+design/i, /distributed\s+systems/i, /high[- ]level\s+design/i] },
  { name: "DSA", patterns: [/data\s+structures\s*(?:&|and)\s*algorithms/i, /(?<![A-Za-z0-9])DSA(?![A-Za-z0-9])/] },
  { name: "OOP", patterns: [/object[- ]oriented\s+programming/i, /(?<![A-Za-z0-9])OOPs?(?![A-Za-z0-9])/] },
  { name: "AutoCAD", patterns: [/(?<![A-Za-z0-9])autocad(?![A-Za-z0-9])/i] },
  { name: "SolidWorks", patterns: [/(?<![A-Za-z0-9])solidworks(?![A-Za-z0-9])/i, /(?<![A-Za-z0-9])catia(?![A-Za-z0-9])/i] },
  { name: "ANSYS", patterns: [/(?<![A-Za-z0-9])ansys(?![A-Za-z0-9])/i] },
  { name: "MATLAB", patterns: [/(?<![A-Za-z0-9])(?:matlab|simulink)(?![A-Za-z0-9])/i] },
  { name: "VLSI", patterns: [/(?<![A-Za-z0-9])vlsi(?![A-Za-z0-9])/i, /(?<![A-Za-z0-9])(?:verilog|vhdl|fpga)(?![A-Za-z0-9])/i] },
  { name: "Embedded C", patterns: [/embedded\s*(?:c|systems)/i, /microcontrollers?/i] },
  { name: "Arduino / STM32", patterns: [/(?<![A-Za-z0-9])(?:arduino|stm32|raspberry\s+pi|esp32)(?![A-Za-z0-9])/i] },
  { name: "IoT", patterns: [/(?<![A-Za-z0-9])IoT(?![A-Za-z0-9])/, /internet\s+of\s+things/i, /(?<![A-Za-z0-9])mqtt(?![A-Za-z0-9])/i] },
  { name: "PLC / SCADA", patterns: [/(?<![A-Za-z0-9])(?:plc|scada)(?![A-Za-z0-9])/i] },
  { name: "Financial Modeling", patterns: [/financial\s+modeling/i, /valuation/i, /corporate\s+finance/i] },
  { name: "Accounting / Tally", patterns: [/(?<![A-Za-z0-9])tally(?![A-Za-z0-9])/i, /(?<![A-Za-z0-9])GST(?![A-Za-z0-9])/, /financial\s+accounting/i] },
  { name: "Digital Marketing", patterns: [/digital\s+marketing/i, /google\s+analytics/i, /\bSEO\b/] },
];

function decodePdfLiteralString(s: string): string {
  return s
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, " ")
    .replace(/\\t/g, " ")
    .replace(/\\\(/g, "(")
    .replace(/\\\)/g, ")")
    .replace(/\\\\/g, "\\")
    .replace(/\\([0-7]{1,3})/g, (_, oct: string) => String.fromCharCode(parseInt(oct, 8)));
}

function parseToUnicodeCMap(cmapStream: string): Map<number, string> {
  const map = new Map<number, string>();

  const bfCharRe = /beginbfchar([\s\S]*?)endbfchar/g;
  let m: RegExpExecArray | null;
  while ((m = bfCharRe.exec(cmapStream)) !== null) {
    const pairRe = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
    let p: RegExpExecArray | null;
    while ((p = pairRe.exec(m[1])) !== null) {
      const src = parseInt(p[1], 16);
      const hexParts = p[2].match(/.{1,4}/g) || [];
      const dst = hexParts.map((h) => String.fromCodePoint(parseInt(h, 16))).join("");
      map.set(src, dst);
    }
  }

  const bfRangeRe = /beginbfrange([\s\S]*?)endbfrange/g;
  while ((m = bfRangeRe.exec(cmapStream)) !== null) {
    const lines = m[1].trim().split(/\r?\n/);
    for (const ln of lines) {
      const arrM = ln.match(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*\[([\s\S]*?)\]/);
      if (arrM) {
        const start = parseInt(arrM[1], 16);
        const items = Array.from(arrM[3].matchAll(/<([0-9A-Fa-f]+)>/g)).map((x) => x[1]);
        items.forEach((hex, idx) => {
          const hexParts = hex.match(/.{1,4}/g) || [];
          map.set(
            start + idx,
            hexParts.map((h) => String.fromCodePoint(parseInt(h, 16))).join("")
          );
        });
        continue;
      }
      const rngM = ln.match(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/);
      if (rngM) {
        const s1 = parseInt(rngM[1], 16);
        const e1 = parseInt(rngM[2], 16);
        const u1 = parseInt(rngM[3], 16);
        for (let code = s1; code <= e1 && code - s1 < 512; code++) {
          map.set(code, String.fromCodePoint(u1 + (code - s1)));
        }
      }
    }
  }

  return map;
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : " ";
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : " ";
    });
}

function wordXmlToPlainText(xml: string): string {
  return decodeXmlEntities(
    xml
      .replace(/<w:tab[^>]*\/>/gi, " ")
      .replace(/<w:(?:br|cr)[^>]*\/>/gi, "\n")
      .replace(/<\/w:tc>/gi, " | ")
      .replace(/<\/w:p>/gi, "\n")
      .replace(/<\/w:tr>/gi, "\n")
      .replace(/<[^>]+>/g, "")
  )
    .replace(/\r/g, "")
    .split("\n")
    .map((line) =>
      line
        .replace(/[^\x20-\x7E\u00A0-\u024F\u2013\u2014\u2022]/g, " ")
        .replace(/\s*\|\s*$/, "")
        .replace(/^\s*\|\s*/, "")
        .replace(/[ \t]+/g, " ")
        .trim()
    )
    .filter((line) => line.length > 0)
    .join("\n");
}

/**
 * Zero-dependency DOCX (ZIP + WordprocessingML) text extractor using Node's built-in zlib.
 * Reads the ZIP Central Directory (accurate compressed sizes even when data descriptors are used)
 * and extracts word/header*.xml, word/document.xml, and word/footer*.xml in reading order.
 */
function extractTextFromDocxBuffer(buffer: Buffer): string {
  if (buffer.length < 22) return "";

  const entries: Array<{
    name: string;
    compressionMethod: number;
    compressedSize: number;
    localHeaderOffset: number;
  }> = [];

  // 1. Locate End of Central Directory (EOCD) signature 0x06054b50
  const minEocdOffset = Math.max(0, buffer.length - 65557);
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= minEocdOffset; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset !== -1) {
    const cdSize = buffer.readUInt32LE(eocdOffset + 12);
    const cdOffset = buffer.readUInt32LE(eocdOffset + 16);
    let ptr = cdOffset;
    const cdEnd = Math.min(buffer.length, cdOffset + cdSize);

    while (ptr + 46 <= cdEnd && buffer.readUInt32LE(ptr) === 0x02014b50) {
      const compressionMethod = buffer.readUInt16LE(ptr + 10);
      const compressedSize = buffer.readUInt32LE(ptr + 20);
      const fileNameLen = buffer.readUInt16LE(ptr + 28);
      const extraLen = buffer.readUInt16LE(ptr + 30);
      const commentLen = buffer.readUInt16LE(ptr + 32);
      const localHeaderOffset = buffer.readUInt32LE(ptr + 42);
      const name = buffer.toString("utf8", ptr + 46, ptr + 46 + fileNameLen);
      entries.push({ name, compressionMethod, compressedSize, localHeaderOffset });
      ptr += 46 + fileNameLen + extraLen + commentLen;
    }
  } else {
    // Fallback: scan Local File Headers directly (0x04034b50)
    let ptr = 0;
    while (ptr + 30 <= buffer.length) {
      if (buffer.readUInt32LE(ptr) !== 0x04034b50) {
        ptr++;
        continue;
      }
      const compressionMethod = buffer.readUInt16LE(ptr + 8);
      const compressedSize = buffer.readUInt32LE(ptr + 18);
      const fileNameLen = buffer.readUInt16LE(ptr + 26);
      const extraLen = buffer.readUInt16LE(ptr + 28);
      const name = buffer.toString("utf8", ptr + 30, ptr + 30 + fileNameLen);
      entries.push({ name, compressionMethod, compressedSize, localHeaderOffset: ptr });
      const dataStart = ptr + 30 + fileNameLen + extraLen;
      ptr = compressedSize > 0 ? dataStart + compressedSize : dataStart + 1;
    }
  }

  const targetEntries = entries
    .filter((e) => /^word\/(?:document|header\d*|footer\d*)\.xml$/i.test(e.name))
    .sort((a, b) => {
      const rank = (n: string) =>
        /^word\/header/i.test(n) ? 0 : /^word\/document\.xml$/i.test(n) ? 1 : 2;
      return rank(a.name) - rank(b.name) || a.name.localeCompare(b.name);
    });

  const sections: string[] = [];
  for (const entry of targetEntries) {
    const off = entry.localHeaderOffset;
    if (off + 30 > buffer.length || buffer.readUInt32LE(off) !== 0x04034b50) continue;
    const localNameLen = buffer.readUInt16LE(off + 26);
    const localExtraLen = buffer.readUInt16LE(off + 28);
    const dataStart = off + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + entry.compressedSize;
    if (entry.compressedSize <= 0 || dataEnd > buffer.length) continue;

    const rawSlice = buffer.subarray(dataStart, dataEnd);
    let xml = "";
    try {
      if (entry.compressionMethod === 0) {
        xml = rawSlice.toString("utf8");
      } else if (entry.compressionMethod === 8) {
        xml = zlib.inflateRawSync(rawSlice).toString("utf8");
      }
    } catch {
      continue;
    }

    const text = wordXmlToPlainText(xml);
    if (text) sections.push(text);
  }

  return sections.join("\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, 24000);
}

/**
 * Detects raw ZIP / binary garbage that previously occurred when .docx files
 * were decoded as raw UTF-8 without unzipping.
 */
export function isCorruptedResumeText(text: string): boolean {
  if (!text || !text.trim()) return false;
  const sample = text.slice(0, 1200);
  if (/word\/document\.xml|\[Content_Types\]\.xml|_rels\/\.rels|word\/styles\.xml/i.test(sample)) {
    return true;
  }
  if (/^PK[\s\x00-\x1F]/i.test(sample.trim())) {
    return true;
  }
  // Check if text has unusually high density of non-dictionary symbol-mixed tokens (like bEe$2mfY)
  const tokens = sample.split(/\s+/).filter((t) => t.length >= 4);
  if (tokens.length >= 12) {
    const gibberishCount = tokens.filter(
      (t) =>
        /[$^~`\\{}[\]]/.test(t) ||
        (/[a-z][A-Z][a-z]/.test(t) && /\d/.test(t) && !/^(?:http|www\.|mailto:)/i.test(t))
    ).length;
    if (gibberishCount / tokens.length > 0.18) {
      return true;
    }
  }
  return false;
}

/**
 * Detects corrupted single-line profile fields (e.g. `bEe$2mfY` leaked into `college_branch`).
 */
export function isCorruptedFieldValue(value: string): boolean {
  const v = (value || "").trim();
  if (!v) return false;
  if (/[$^~`\\<>]/.test(v)) return true;
  if (/word\/document\.xml|\[Content_Types\]\.xml|^PK\b/i.test(v)) return true;
  // Short single token mixing uppercase, lowercase, and digits without spaces (random binary/base64 artifact)
  if (!/\s/.test(v) && v.length >= 5 && v.length <= 24) {
    const hasLower = /[a-z]/.test(v);
    const hasUpper = /[A-Z]/.test(v);
    const hasDigit = /\d/.test(v);
    const knownDegree = /^(?:B\.?Tech|M\.?Tech|B\.?Sc|M\.?Sc|B\.?Com|B\.?E\.?|MCA|MBA|BCA|BBA|PhD)$/i.test(v);
    if (!knownDegree && hasLower && hasUpper && hasDigit && /[a-z][A-Z]/.test(v)) {
      return true;
    }
  }
  return false;
}

const SKILL_ALIAS_MAP: Record<string, string> = {
  js: "JavaScript",
  javascript: "JavaScript",
  ts: "TypeScript",
  typescript: "TypeScript",
  html: "HTML/CSS",
  html5: "HTML/CSS",
  css: "HTML/CSS",
  css3: "HTML/CSS",
  "html/css": "HTML/CSS",
  nodejs: "Node.js",
  "node.js": "Node.js",
  reactjs: "React",
  "react.js": "React",
  nextjs: "Next.js",
  "next.js": "Next.js",
  vuejs: "Vue",
  "vue.js": "Vue",
  postgres: "PostgreSQL",
  postgresql: "PostgreSQL",
  mongo: "MongoDB",
  mongodb: "MongoDB",
  k8s: "Kubernetes",
  sfdc: "Salesforce",
  salesforce: "Salesforce",
  lwc: "LWC",
  apex: "Apex",
  soql: "SOQL",
  sql: "SQL",
  aws: "AWS",
  gcp: "GCP",
  git: "Git",
  github: "Git",
  "ci/cd": "CI/CD",
  rest: "REST API",
  "rest api": "REST API",
};

export function isSectionHeadingLike(value: string): boolean {
  const clean = (value || "")
    .replace(/\([^)]*\)/g, "")
    .replace(/[:\-–—|]+$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  if (!clean || clean.length > 75) return false;
  if (
    /^(?:professional\s+summary|summary|about|profile\s+summary|career\s+objective|objective|professional\s+experience|work\s+experience|relevant\s+experience|experience\s+summary|experience|employment\s+history|work\s+history|career\s+history|employment|internship\s+experience|internships?|projects?|academic\s+projects?|key\s+projects?|personal\s+projects?|capstone\s+projects?|selected\s+projects?|education|academic\s+background|academics|educational\s+qualifications?|academic\s+qualifications?|qualifications|certifications?|licenses?\s*(?:&|and)\s*certifications?|credentials?|technical\s+skills|skills|top\s+skills|core\s+skills|key\s+skills|skills\s*(?:&|and)\s*tools|core\s+competencies|tools\s*(?:&|and)\s*technologies|achievements|awards|honors?\s*(?:&|and|-)\s*awards?|publications?|volunteering|declaration|languages|hobbies|interests|references|contact)$/.test(
      clean
    )
  ) {
    return true;
  }
  // Catch custom headings like "AI & AGENTIC AI PROJECTS", "CLOUD & DEVOPS PROJECTS", "SALESFORCE SKILLS"
  if (
    clean.split(/\s+/).length <= 6 &&
    /(?:^|\s)(?:projects|skills|certifications|achievements|competencies|technologies|responsibilities|highlights)$/.test(
      clean
    )
  ) {
    return true;
  }
  return false;
}

export function isSkillListLike(value: string): boolean {
  const clean = (value || "").replace(/\s+/g, " ").trim();
  if (!clean) return false;
  if (/^(?:skills|tech\s*stack|technologies|tools|core\s+skills)\s*:/i.test(clean)) return true;
  const commaCount = (clean.match(/,/g) || []).length;
  // Multiple commas (e.g. "API, Git, Azure DevOps") indicate a skill/tool list, not a job title
  if (commaCount >= 2) return true;
  // Single comma with short tech tokens and no genuine role noun
  if (commaCount === 1) {
    const hasGenuineRoleNoun =
      /\b(developer|engineer|administrator|admin|analyst|architect|consultant|scientist|intern|trainee|lead|specialist|manager|associate|designer|tester|sdet|sde|sre|scrum\s+master)\b/i.test(
        clean
      );
    if (!hasGenuineRoleNoun) return true;
  }
  return false;
}

export function isValidCompanyName(value: string): boolean {
  const clean = (value || "").replace(/\s+/g, " ").trim();
  if (!clean || clean.length < 2 || clean.length > 80) return false;
  if (isCorruptedFieldValue(clean) || isSectionHeadingLike(clean) || isSkillListLike(clean)) {
    return false;
  }
  if (/^Page\s+\d+\s+of\s+\d+$/i.test(clean)) return false;
  if (/^(?:full-time|part-time|internship|contract|freelance|self-employed)$/i.test(clean)) {
    return false;
  }
  return true;
}

export function isValidJobTitle(value: string): boolean {
  const clean = (value || "").replace(/\s+/g, " ").trim();
  if (!clean || clean.length < 2 || clean.length > 90) return false;
  if (isCorruptedFieldValue(clean) || isSectionHeadingLike(clean) || isSkillListLike(clean)) {
    return false;
  }
  if (/^Page\s+\d+\s+of\s+\d+$/i.test(clean)) return false;
  return true;
}

export function normalizeAndDedupeSkills(skills: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of skills) {
    const trimmed = String(raw || "").trim();
    if (!trimmed || isCorruptedFieldValue(trimmed)) continue;
    const canonical = SKILL_ALIAS_MAP[trimmed.toLowerCase()] || trimmed;
    const key = canonical.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(canonical);
    }
  }
  return out;
}

export function extractTextFromBuffer(buffer: Buffer, filename: string): string {
  const lower = filename.toLowerCase();

  if (lower.endsWith(".txt") || lower.endsWith(".md") || lower.endsWith(".csv")) {
    return buffer.toString("utf8");
  }

  // Handle .docx (or any ZIP-packaged Word document starting with PK\x03\x04)
  const isZipMagic =
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04;
  if (lower.endsWith(".docx") || isZipMagic) {
    const docxText = extractTextFromDocxBuffer(buffer);
    if (docxText) return docxText;
    // Never fall back to dumping raw ZIP binary bytes into resume_text
    return "";
  }

  if (lower.endsWith(".pdf")) {
    const raw = buffer.toString("latin1");
    const decodedStreams: string[] = [];
    const globalCMap = new Map<number, string>();

    const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
    let match: RegExpExecArray | null;
    while ((match = streamRegex.exec(raw)) !== null) {
      const streamBuf = Buffer.from(match[1], "latin1");
      let decoded = "";
      try {
        decoded = zlib.inflateSync(streamBuf).toString("latin1");
      } catch {
        decoded = match[1];
      }
      if (decoded.includes("beginbfchar") || decoded.includes("beginbfrange")) {
        const cmap = parseToUnicodeCMap(decoded);
        for (const [k, v] of cmap) {
          if (!globalCMap.has(k)) globalCMap.set(k, v);
        }
      } else if (decoded.includes(" Tf") && decoded.includes("BT")) {
        decodedStreams.push(decoded);
      }
    }

    const lines: string[] = [];
    for (const s of decodedStreams) {
      const btBlocks = s.match(/BT[\s\S]*?ET/g) || [];
      let prevY: number | null = null;

      for (const block of btBlocks) {
        const tmMatches = Array.from(
          block.matchAll(
            /-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?\s+(-?\d+(?:\.\d+)?)\s+Tm/g
          )
        );
        const curY = tmMatches.length > 0 ? parseFloat(tmMatches[0][1]) : null;

        let blockText = "";

        const tjArrays = block.matchAll(/\[([\s\S]*?)\]\s*TJ/g);
        let matchedArray = false;
        for (const arr of tjArrays) {
          matchedArray = true;
          const inner = arr[1];
          const tokenRe = /\(([^()\\]*(?:\\.[^()\\]*)*)\)|<([0-9A-Fa-f]+)>|(-?\d+(?:\.\d+)?)/g;
          let tk: RegExpExecArray | null;
          while ((tk = tokenRe.exec(inner)) !== null) {
            if (tk[1] !== undefined) {
              blockText += decodePdfLiteralString(tk[1]);
            } else if (tk[2] !== undefined) {
              const hex = tk[2];
              const step = hex.length % 4 === 0 ? 4 : 2;
              for (let i = 0; i < hex.length; i += step) {
                const code = parseInt(hex.slice(i, i + step), 16);
                blockText +=
                  globalCMap.get(code) ||
                  (code >= 32 && code <= 126 ? String.fromCharCode(code) : "");
              }
            } else if (tk[3] !== undefined) {
              const kern = parseFloat(tk[3]);
              if (kern < -180 && !blockText.endsWith(" ")) {
                blockText += " ";
              }
            }
          }
        }

        if (!matchedArray) {
          const singleTj = block.matchAll(
            /(?:\(([^()\\]*(?:\\.[^()\\]*)*)\)|<([0-9A-Fa-f]+)>)\s*Tj/g
          );
          for (const st of singleTj) {
            if (st[1] !== undefined) {
              blockText += decodePdfLiteralString(st[1]);
            } else if (st[2] !== undefined) {
              const hex = st[2];
              const step = hex.length % 4 === 0 ? 4 : 2;
              for (let i = 0; i < hex.length; i += step) {
                const code = parseInt(hex.slice(i, i + step), 16);
                blockText +=
                  globalCMap.get(code) ||
                  (code >= 32 && code <= 126 ? String.fromCharCode(code) : "");
              }
            }
          }
        }

        const cleaned = blockText.replace(/[^\x20-\x7E\u00A0-\u024F\n]/g, " ").trim();
        if (!cleaned) continue;

        if (
          lines.length > 0 &&
          curY !== null &&
          prevY !== null &&
          Math.abs(curY - prevY) <= 2.5
        ) {
          lines[lines.length - 1] = `${lines[lines.length - 1]}${
            lines[lines.length - 1].endsWith("-") || /^[.,|:;)]/.test(cleaned) ? "" : " "
          }${cleaned}`.replace(/\s+/g, " ");
        } else {
          lines.push(cleaned);
        }
        if (curY !== null) prevY = curY;
      }
    }

    if (lines.length > 0) {
      return lines
        .join("\n")
        .replace(/[ \t]+/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
        .slice(0, 24000);
    }

    return raw.replace(/[^\x20-\x7E\n]/g, " ").replace(/\s+/g, " ").slice(0, 12000);
  }

  const ascii = buffer.toString("utf8").replace(/<[^>]+>/g, " ");
  return ascii.replace(/[^\x20-\x7E\n]/g, " ").replace(/\s+/g, " ").slice(0, 16000);
}

export function extractSkillsFromText(text: string): string[] {
  if (!text || !text.trim() || isCorruptedResumeText(text)) return [];
  const found: string[] = [];
  const seen = new Set<string>();

  for (const item of SKILL_DICTIONARY) {
    if (item.requiresContext && !item.requiresContext.test(text)) {
      continue;
    }
    if (item.patterns.some((p) => p.test(text)) && !seen.has(item.name)) {
      seen.add(item.name);
      found.push(item.name);
    }
  }
  return found;
}

export interface ExtractedEducationItem {
  degree: string;
  school: string;
  year: string;
}

export interface ExtractedResumeFields {
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  linkedinUrl: string;
  githubUrl: string;
  trailheadUrl: string;
  education: string;
  graduationYear: string;
  educationItems: ExtractedEducationItem[];
  totalYearsExperience: string;
  currentCompany: string;
  currentDesignation: string;
  cgpa: string;
  projects: string[];
}

const NON_NAME_HEADER_RE =
  /\b(resume|curriculum|vitae|summary|profile|objective|experience|education|projects|skills|certifications|contact|address|india|hyderabad|bengaluru|bangalore|chennai|mumbai|pune|delhi|visakhapatnam|developer|engineer|administrator|analyst|architect|consultant|intern|student|graduate|university|college|institute|b\.?tech|m\.?tech|mca|mba|bsc|bcom)\b/i;

function extractTopHeaderName(lines: string[]): string {
  for (const rawLine of lines.slice(0, 6)) {
    const candidate = rawLine
      .split(/\s*[|·•—–]\s*/)[0]
      .replace(/\([^)]*\)/g, "")
      .trim();
    if (candidate.length < 4 || candidate.length > 48) continue;
    if (/[@0-9:/\\]/.test(candidate)) continue;
    if (NON_NAME_HEADER_RE.test(candidate)) continue;

    const words = candidate.split(/\s+/).filter(Boolean);
    if (words.length >= 2 && words.length <= 4 && words.every((w) => /^[A-Za-z.'-]+$/.test(w))) {
      return words
        .map((w) =>
          w.length <= 2 && w === w.toUpperCase()
            ? w
            : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
        )
        .join(" ");
    }
  }
  return "";
}

const MONTH_MAP: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

const MONTH_NAME_PATTERN =
  "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";

const PRESENT_PATTERN = "(?:Present|Current|Now|Ongoing|Till\\s*Date|To\\s*Date)";

function parseTwoOrFourDigitYear(raw: string): number {
  const cleaned = raw.replace(/^'/, "").trim();
  const n = parseInt(cleaned, 10);
  if (!Number.isFinite(n)) return NaN;
  if (cleaned.length === 2) {
    return n >= 70 ? 1900 + n : 2000 + n;
  }
  return n;
}

/**
 * Extracts all work-history date intervals from experience lines as [startMonthIdx, endMonthIdx]
 * where monthIdx = year * 12 + month (0-based), then merges overlapping intervals so multi-job
 * careers (e.g. "Jun 2018 - Dec 2022" + "Jan 2023 - Present") compute the true total span
 * instead of only a single recent 3-year job.
 */
export function computeYearsFromDateLines(expLines: string[]): number {
  const now = new Date();
  const currentYear = Math.max(2025, now.getFullYear());
  const currentMonthIdx = currentYear * 12 + now.getMonth();
  const intervals: Array<[number, number]> = [];

  const monthYearRangeRe = new RegExp(
    `\\b(${MONTH_NAME_PATTERN})\\.?\\s*'?((?:19|20)\\d{2}|\\d{2})\\s*(?:[-–—]|\\bto\\b)\\s*(?:(${PRESENT_PATTERN})|(?:(${MONTH_NAME_PATTERN})\\.?\\s*'?((?:19|20)\\d{2}|\\d{2})))\\b`,
    "gi"
  );
  const slashRangeRe = new RegExp(
    `\\b(0?[1-9]|1[0-2])\\s*/\\s*((?:19|20)\\d{2})\\s*(?:[-–—]|\\bto\\b)\\s*(?:(${PRESENT_PATTERN})|(0?[1-9]|1[0-2])\\s*/\\s*((?:19|20)\\d{2}))\\b`,
    "gi"
  );
  const yearOnlyRangeRe = new RegExp(
    `\\b((?:19|20)\\d{2})\\s*(?:[-–—]|\\bto\\b)\\s*(${PRESENT_PATTERN}|(?:19|20)\\d{2})\\b`,
    "gi"
  );

  for (const ln of expLines) {
    let matchedOnLine = false;

    for (const m of ln.matchAll(monthYearRangeRe)) {
      const sm = MONTH_MAP[m[1].toLowerCase()];
      const sy = parseTwoOrFourDigitYear(m[2]);
      if (sm === undefined || !Number.isFinite(sy) || sy < 1975 || sy > currentYear + 1) continue;
      const startIdx = sy * 12 + sm;
      let endIdx: number;
      if (m[3]) {
        endIdx = currentMonthIdx;
      } else {
        const em = MONTH_MAP[(m[4] || "").toLowerCase()];
        const ey = parseTwoOrFourDigitYear(m[5] || "");
        if (em === undefined || !Number.isFinite(ey) || ey < sy || ey > currentYear + 1) continue;
        endIdx = ey * 12 + em + 1;
      }
      if (endIdx > startIdx && endIdx - startIdx <= 45 * 12) {
        intervals.push([startIdx, endIdx]);
        matchedOnLine = true;
      }
    }

    if (!matchedOnLine) {
      for (const m of ln.matchAll(slashRangeRe)) {
        const sm = parseInt(m[1], 10) - 1;
        const sy = parseInt(m[2], 10);
        if (sy < 1975 || sy > currentYear + 1) continue;
        const startIdx = sy * 12 + sm;
        let endIdx: number;
        if (m[3]) {
          endIdx = currentMonthIdx;
        } else {
          const em = parseInt(m[4], 10) - 1;
          const ey = parseInt(m[5], 10);
          if (ey < sy || ey > currentYear + 1) continue;
          endIdx = ey * 12 + em + 1;
        }
        if (endIdx > startIdx && endIdx - startIdx <= 45 * 12) {
          intervals.push([startIdx, endIdx]);
          matchedOnLine = true;
        }
      }
    }

    if (!matchedOnLine) {
      for (const m of ln.matchAll(yearOnlyRangeRe)) {
        const sy = parseInt(m[1], 10);
        if (sy < 1975 || sy > currentYear + 1) continue;
        const startIdx = sy * 12;
        const endIdx = new RegExp(`^${PRESENT_PATTERN}$`, "i").test(m[2])
          ? currentMonthIdx
          : parseInt(m[2], 10) * 12;
        if (endIdx > startIdx && endIdx - startIdx <= 45 * 12) {
          intervals.push([startIdx, endIdx]);
        }
      }
    }
  }

  if (intervals.length > 0) {
    intervals.sort((a, b) => a[0] - b[0]);
    const merged: Array<[number, number]> = [intervals[0]];
    for (let i = 1; i < intervals.length; i++) {
      const prev = merged[merged.length - 1];
      const cur = intervals[i];
      if (cur[0] <= prev[1] + 2) {
        prev[1] = Math.max(prev[1], cur[1]);
      } else {
        merged.push([cur[0], cur[1]]);
      }
    }
    const totalMonths = merged.reduce((sum, [s, e]) => sum + Math.max(0, e - s), 0);
    return Math.round((totalMonths / 12) * 10) / 10;
  }

  // Fallback: sum LinkedIn-style role duration annotations like "· 3 yrs 2 mos" or standalone "3 yrs 4 mos" / "(3 years 4 months)"
  const durEntries: Array<{ months: number; isCompanySummary: boolean }> = [];
  for (const ln of expLines) {
    const durMatch =
      ln.match(
        /[·•|]\s*(?:(\d{1,2})\s*(?:yrs?|years?))?\s*(?:(\d{1,2})\s*(?:mos?|months?))?(?=\s|$|\))/i
      ) ||
      ln.match(
        /^\s*(?:[-–—]\s*)?\(?\s*(?:(\d{1,2})\s*(?:yrs?|years?))?\s*(?:(\d{1,2})\s*(?:mos?|months?))?\s*\)?\s*$/i
      );
    if (durMatch && (durMatch[1] || durMatch[2])) {
      const yrs = parseInt(durMatch[1] || "0", 10) || 0;
      const mos = parseInt(durMatch[2] || "0", 10) || 0;
      const entryMonths = yrs * 12 + mos;
      if (entryMonths > 0 && entryMonths <= 40 * 12) {
        const isCompanySummary = /^(?:full-time|part-time|contract|self-employed|freelance)\s*[·•]/i.test(
          ln
        );
        durEntries.push({ months: entryMonths, isCompanySummary });
      }
    }
  }
  const hasNonSummaryDur = durEntries.some((d) => !d.isCompanySummary);
  const sumMonths = durEntries
    .filter((d) => !(hasNonSummaryDur && d.isCompanySummary))
    .reduce((acc, d) => acc + d.months, 0);
  if (sumMonths >= 12) {
    return Math.round((sumMonths / 12) * 10) / 10;
  }

  return 0;
}

function formatExperienceYears(years: number, hasPlus: boolean): string {
  if (!Number.isFinite(years) || years < 1 || years > 40) return "";
  const rounded = Math.round(years * 10) / 10;
  const isWhole = Math.abs(rounded - Math.round(rounded)) < 0.05;
  if (isWhole) {
    return `${Math.round(rounded)}+ Years`;
  }
  return `${rounded}${hasPlus ? "+" : ""} Years`;
}

function extractExplicitExperienceYears(text: string): { years: number; hasPlus: boolean; formatted: string } {
  const sample = text.slice(0, 4500);
  const candidates: Array<{ years: number; hasPlus: boolean; priority: number }> = [];

  const addCandidate = (rawNum: string, rawMonths: string | undefined, plusFlag: boolean, priority: number) => {
    const base = parseFloat(rawNum);
    if (!Number.isFinite(base) || base < 0.5 || base > 40) return;
    const extraMonths = rawMonths ? parseInt(rawMonths, 10) : 0;
    const total =
      Number.isFinite(extraMonths) && extraMonths > 0 && extraMonths < 12
        ? Math.round((base + extraMonths / 12) * 10) / 10
        : base;
    if (total >= 1 && total <= 40) {
      candidates.push({ years: total, hasPlus: plusFlag, priority });
    }
  };

  // Pattern 1: "Total Experience: 7 Years", "Work Experience - 7.5+ yrs", "Experience: 7 years 6 months"
  const labelBeforeRe =
    /\b(total\s+(?:work\s+|professional\s+|it\s+|relevant\s+)?experience|overall\s+experience|work\s+experience|professional\s+experience|experience)\s*[:=\-–—]\s*(?:over\s+|more\s+than\s+|nearly\s+|approx\.?\s*)?(\d{1,2}(?:\.\d{1,2})?)\s*(\+?)\s*(?:years?|yrs?)(?:\s*(?:and\s*)?(\d{1,2})\s*(?:months?|mos?))?/gi;
  for (const m of sample.matchAll(labelBeforeRe)) {
    const isTotal = /total|overall/i.test(m[1]);
    addCandidate(m[2], m[4], Boolean(m[3]) || /over|more\s+than/i.test(m[0]), isTotal ? 3 : 2);
  }

  // Pattern 2: "7+ years of professional/Salesforce/rich/relevant experience", "over 7.5 years experience"
  const numBeforeRe =
    /(?:(over|more\s+than|nearly|approx\.?|around|almost)\s+)?(\d{1,2}(?:\.\d{1,2})?)\s*(\+?)\s*(?:years?|yrs?)(?:\s*(?:and\s*)?(\d{1,2})\s*(?:months?|mos?))?\s+(?:of\s+)?(?:[A-Za-z0-9/+&-]+\s+){0,5}?(?:experience|exp\.?)(?![A-Za-z])/gi;
  for (const m of sample.matchAll(numBeforeRe)) {
    const full = m[0].toLowerCase();
    const isTotal = /total|overall|professional|industry|software|it\s+exp|relevant|rich|extensive|combined/i.test(full);
    const hasPlus = Boolean(m[3]) || Boolean(m[1] && /over|more\s+than/i.test(m[1]));
    addCandidate(m[2], m[4], hasPlus, isTotal ? 3 : 2);
  }

  // Pattern 3: Headline parenthetical "(7+ Years Exp)" or "(7 Years)"
  const parenRe = /\(\s*(\d{1,2}(?:\.\d{1,2})?)\s*(\+?)\s*(?:years?|yrs?)(?:\s*(?:of\s+)?(?:exp\.?|experience))?\s*\)/gi;
  for (const m of sample.slice(0, 600).matchAll(parenRe)) {
    addCandidate(m[1], undefined, Boolean(m[2]), 3);
  }

  if (candidates.length === 0) {
    return { years: 0, hasPlus: false, formatted: "" };
  }

  // Prefer highest total career years (never let a 3-year skill-level mention beat a 7-year career total)
  candidates.sort((a, b) => {
    if (b.years !== a.years) return b.years - a.years;
    return b.priority - a.priority;
  });
  const best = candidates[0];
  return {
    years: best.years,
    hasPlus: best.hasPlus,
    formatted: formatExperienceYears(best.years, best.hasPlus),
  };
}

const DEGREE_STRONG_RE =
  /\b(?:B\.?\s*Tech\.?|M\.?\s*Tech\.?|B\.?\s*Sc\.?|M\.?\s*Sc\.?|B\.?\s*Com\.?|M\.?\s*Com\.?|B\.?\s*C\.?\s*A\.?|M\.?\s*C\.?\s*A\.?|M\.?\s*B\.?\s*A\.?|B\.?\s*B\.?\s*A\.?|P\.?\s*G\.?\s*D\.?\s*M\.?|B\.?\s*Pharm\.?|M\.?\s*Pharm\.?|B\.?\s*Arch\.?|Ph\.?\s*D\.?|Bachelor\s+of\s+[A-Za-z]+(?:\s+[A-Za-z]+){0,3}|Master\s+of\s+[A-Za-z]+(?:\s+[A-Za-z]+){0,3}|Doctor\s+of\s+[A-Za-z]+|Post\s+Graduate\s+Diploma(?:\s+in\s+[A-Za-z&/ ]{2,40})?|Diploma\s+in\s+[A-Za-z&/ ]{2,40})\b/i;

const DEGREE_BE_ME_RE =
  /\b(?:B\.?\s*E\.?|M\.?\s*E\.?|B\.?\s*S\.?|M\.?\s*S\.?)(?=\s*(?:\(|,|-|–|—|\||in\b|Computer|Civil|Mechanical|Electronics|Electrical|Information|Software|Data|Engineering|CSE|ECE|EEE|IT\b|$))/;

const SCHOOL_KEYWORD_RE =
  /\b(university|college|institute|institution|school\s+of|academy|polytechnic|iit\b|nit\b|iiit\b|bits\b|vit\b|srm\b|jntu[a-z]?|anna\s+univ|osmania|andhra\s+univ|vtu\b|visvesvaraya|manipal|amity|lpu\b|kiit\b|rvce|bmsce|pes\b|mit\b|campus)\b/i;

const BRANCH_KEYWORD_RE =
  /\b(computer\s+science|information\s+technology|electronics\s*(?:&|and)?\s*communication|electrical\s*(?:&|and)?\s*electronics|mechanical\s+engineering|civil\s+engineering|chemical\s+engineering|aerospace|biotechnology|data\s+science|artificial\s+intelligence|machine\s+learning|cyber\s*security|software\s+engineering|computer\s+applications|business\s+administration|finance|marketing|human\s+resources|operations|commerce|mathematics|statistics|physics|chemistry|cse\b|ece\b|eee\b|aiml\b|ai\s*&\s*ml)\b/i;

function extractGraduationYearFromText(s: string): string {
  // If a date range like "2016 - 2020" or "Aug 2016 – May 2020" exists, the graduation year is the END year
  const rangeMatch = s.match(
    /\b(?:(?:19|20)\d{2})\s*(?:[-–—]|\bto\b)\s*(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+)?((?:19|20)\d{2}|Present|Expected\s+(?:20\d{2}))\b/i
  );
  if (rangeMatch?.[1]) {
    const yr = rangeMatch[1].match(/(19|20)\d{2}/);
    if (yr) return yr[0];
    if (/present/i.test(rangeMatch[1])) return String(Math.max(2025, new Date().getFullYear()));
  }
  const allYears = Array.from(s.matchAll(/\b((?:19[89]\d|20[0-3]\d))\b/g)).map((m) => m[1]);
  if (allYears.length > 0) {
    return allYears[allYears.length - 1];
  }
  return "";
}

function cleanEducationPiece(raw: string): string {
  return raw
    .replace(/\b(?:CGPA|GPA|CPI|Percentage|Marks|Score|Grade)\s*[:=\-]?\s*[\d.%\/ ]+/gi, "")
    .replace(/\(\s*(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+)?(?:19|20)\d{2}\s*(?:[-–—]|\bto\b)\s*(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+)?(?:(?:19|20)\d{2}|Present|Current)\s*\)/gi, "")
    .replace(/\b(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+)?(?:19|20)\d{2}\s*(?:[-–—]|\bto\b)\s*(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+)?(?:(?:19|20)\d{2}|Present|Current)\b/gi, "")
    .replace(/\(\s*(?:19|20)\d{2}\s*\)/g, "")
    .replace(/\b(?:Class\s+of\s+)?(?:19[89]\d|20[0-3]\d)\b/gi, "")
    .replace(/\(\s*\)/g, "")
    .replace(/\(\s*$/, "")
    .replace(/^[\s,|·•—–-]+|[\s,|·•—–-]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function hasDegreeToken(ln: string, insideEduSection: boolean): boolean {
  if (DEGREE_STRONG_RE.test(ln)) return true;
  if (insideEduSection && /\bdiploma\b/i.test(ln)) return true;
  if (insideEduSection && DEGREE_BE_ME_RE.test(ln)) return true;
  if (!insideEduSection && /\b(?:B\.E\.|M\.E\.|B\.S\.|M\.S\.)(?=\s|\(|,|-|$)/.test(ln)) return true;
  return false;
}

/**
 * Extracts structured education entries from multi-line or single-line Education sections
 * (and falls back cleanly to full-resume scan when no explicit Education heading exists).
 */
export function extractEducationItemsFromLines(
  allLines: string[],
  eduSectionLines: string[]
): ExtractedEducationItem[] {
  const items: ExtractedEducationItem[] = [];

  if (eduSectionLines.length > 0) {
    let pendingSchool = "";
    let pendingYear = "";

    for (let i = 0; i < eduSectionLines.length; i++) {
      const ln = eduSectionLines[i];
      if (!ln || ln.length < 3 || ln.length > 180 || isCorruptedFieldValue(ln)) continue;
      if (/^(relevant\s+coursework|coursework|key\s+courses|honors|awards|activities)\s*:/i.test(ln)) {
        continue;
      }

      const lineYear = extractGraduationYearFromText(ln);
      const isDegreeLine = hasDegreeToken(ln, true);
      const isSchoolLine = SCHOOL_KEYWORD_RE.test(ln);
      const isBranchLine = BRANCH_KEYWORD_RE.test(ln);
      const isCgpaOrMetaOnly =
        /^(?:cgpa|gpa|cpi|percentage|grade|score|aggregate|marks|distinction|first\s+class)\b/i.test(ln) ||
        (/^\d{4}\s*[-–—]\s*(?:\d{4}|present)$/i.test(ln));

      if (isCgpaOrMetaOnly) {
        if (lineYear && items.length > 0 && !items[items.length - 1].year) {
          items[items.length - 1].year = lineYear;
        }
        continue;
      }

      if (isDegreeLine) {
        // Split single-line "Degree | School | Year" or "Degree — School (2020)"
        const segments = ln
          .split(/\s*(?:\||—|–|\s-\s)\s*/)
          .map((s) => s.trim())
          .filter(Boolean);

        let degreePart = "";
        let schoolPart = pendingSchool;
        const yearPart = lineYear || pendingYear;
        pendingSchool = "";
        pendingYear = "";

        if (segments.length >= 2) {
          const degIdx = segments.findIndex((seg) => hasDegreeToken(seg, true));
          const schIdx = segments.findIndex((seg, idx) => idx !== degIdx && SCHOOL_KEYWORD_RE.test(seg));
          if (degIdx !== -1) {
            degreePart = cleanEducationPiece(segments[degIdx]);
            // If another segment is a branch (not school and not purely year), append it to degree
            const branchSeg = segments.find(
              (seg, idx) => idx !== degIdx && idx !== schIdx && BRANCH_KEYWORD_RE.test(seg)
            );
            if (branchSeg && !degreePart.toLowerCase().includes(cleanEducationPiece(branchSeg).toLowerCase())) {
              degreePart = `${degreePart} — ${cleanEducationPiece(branchSeg)}`;
            }
          }
          if (schIdx !== -1) {
            schoolPart = cleanEducationPiece(segments[schIdx]);
          } else if (!schoolPart) {
            // Check remaining non-year, non-branch segment
            const other = segments.find(
              (seg, idx) =>
                idx !== degIdx &&
                !BRANCH_KEYWORD_RE.test(seg) &&
                cleanEducationPiece(seg).length >= 3
            );
            if (other) schoolPart = cleanEducationPiece(other);
          }
        } else {
          // Check comma-separated "B.Tech in CSE, JNTU Hyderabad, 2020"
          const commaParts = ln.split(/\s*,\s*/).filter(Boolean);
          const schCommaIdx = commaParts.findIndex((p, idx) => idx > 0 && SCHOOL_KEYWORD_RE.test(p));
          if (schCommaIdx !== -1) {
            degreePart = cleanEducationPiece(commaParts.slice(0, schCommaIdx).join(", "));
            schoolPart = cleanEducationPiece(commaParts.slice(schCommaIdx).join(", "));
          } else {
            degreePart = cleanEducationPiece(ln);
          }
        }

        if (degreePart && !isCorruptedFieldValue(degreePart)) {
          items.push({
            degree: degreePart.slice(0, 120),
            school: (schoolPart || "").slice(0, 100),
            year: yearPart,
          });
        }
        continue;
      }

      // Not a degree line: attach branch / school / year to previous item OR hold as pendingSchool for next degree
      const last = items[items.length - 1];
      if (isBranchLine && !isSchoolLine && last && !BRANCH_KEYWORD_RE.test(last.degree)) {
        const cleanBranch = cleanEducationPiece(ln);
        if (cleanBranch && cleanBranch.length <= 75) {
          last.degree = `${last.degree} (${cleanBranch})`.slice(0, 120);
        }
        if (lineYear && !last.year) last.year = lineYear;
        continue;
      }

      if (isSchoolLine) {
        const cleanSch = cleanEducationPiece(ln);
        if (last && !last.school) {
          last.school = cleanSch.slice(0, 100);
          if (lineYear && !last.year) last.year = lineYear;
        } else {
          pendingSchool = cleanSch.slice(0, 100);
          pendingYear = lineYear;
        }
        continue;
      }

      if (lineYear && last && !last.year) {
        last.year = lineYear;
      }
    }
  }

  // Fallback: scan full resume lines when no Education section yielded a degree
  if (items.length === 0) {
    for (let i = 0; i < allLines.length; i++) {
      const ln = allLines[i];
      if (!ln || ln.length > 160 || isCorruptedFieldValue(ln)) continue;
      // Skip obvious summary sentences ("I am a B.Tech graduate with 7 years of experience...")
      if (/\b(?:years?\s+of\s+|experience\s+in|seeking\s+a|looking\s+for|passionate\s+about)\b/i.test(ln)) {
        continue;
      }
      if (hasDegreeToken(ln, false)) {
        const lineYear = extractGraduationYearFromText(ln);
        const segments = ln.split(/\s*(?:\||—|–|\s-\s)\s*/).map((s) => s.trim()).filter(Boolean);
        const degSeg = segments.find((s) => hasDegreeToken(s, false)) || ln;
        const schSeg = segments.find((s) => s !== degSeg && SCHOOL_KEYWORD_RE.test(s)) || "";
        const nextLn = allLines[i + 1] || "";
        const nextSchool = !schSeg && SCHOOL_KEYWORD_RE.test(nextLn) && nextLn.length <= 100 ? cleanEducationPiece(nextLn) : "";
        const nextYear = !lineYear ? extractGraduationYearFromText(nextLn) : "";
        const cleanDeg = cleanEducationPiece(degSeg);
        if (cleanDeg) {
          items.push({
            degree: cleanDeg.slice(0, 120),
            school: (cleanEducationPiece(schSeg) || nextSchool).slice(0, 100),
            year: lineYear || nextYear,
          });
          break;
        }
      }
    }
  }

  return items.slice(0, 4);
}

function normalizeSectionHeading(ln: string): string {
  return ln
    .replace(/\([^)]*\)/g, "")
    .replace(/[:\-–—|]+$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function extractStructuredFieldsFromResume(text: string): ExtractedResumeFields {
  if (!text || !text.trim() || isCorruptedResumeText(text)) {
    return {
      fullName: "",
      headline: "",
      email: "",
      phone: "",
      linkedinUrl: "",
      githubUrl: "",
      trailheadUrl: "",
      education: "",
      graduationYear: "",
      educationItems: [],
      totalYearsExperience: "",
      currentCompany: "",
      currentDesignation: "",
      cgpa: "",
      projects: [],
    };
  }

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/^[•▪◦\-*]\s*/, "").replace(/\s+/g, " ").trim())
    .filter((l) => l.length > 1 && !/^Page\s+\d+\s+of\s+\d+$/i.test(l));

  const fullName = extractTopHeaderName(lines);

  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = text.match(/(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}/);
  const linkedinMatch = text.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[a-zA-Z0-9_-]+/i);
  const githubMatch = text.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[a-zA-Z0-9_-]+/i);
  const trailheadMatch = text.match(
    /(?:https?:\/\/)?(?:www\.)?salesforce\.com\/trailblazer\/[a-zA-Z0-9_-]+/i
  );

  // Extract CGPA / GPA
  const cgpaMatch =
    text.match(/\b(?:CGPA|GPA|CPI)\s*[:=\-]?\s*(\d(?:\.\d{1,2})?)(?:\s*\/\s*(?:10|4(?:\.0)?))?/i) ||
    text.match(/\b(\d\.\d{1,2})\s*\/\s*10(?:\.0)?\s*(?:CGPA|GPA)?\b/i);
  const cgpa = cgpaMatch?.[1] ? cgpaMatch[1].trim() : "";

  const roleKeywordRe =
    /\b(developer|engineer|administrator|admin|analyst|architect|consultant|scientist|intern|trainee|lead|specialist|manager|associate|designer|tester|sdet|sde|devops|sre|scrum\s+master|product\s+owner|full[- ]?stack|front[- ]?end|back[- ]?end)\b/i;

  // Extract headline from top lines (prefer role/title lines, avoid pure education-only lines and LinkedIn PDF sidebar sections)
  let headline = "";
  let fallbackEduHeadline = "";
  let inSidebarSection = false;
  for (const ln of lines.slice(0, 40)) {
    if (fullName && ln.toLowerCase() === fullName.toLowerCase()) {
      inSidebarSection = false;
      continue;
    }
    const normHead = normalizeSectionHeading(ln);
    if (
      /^(contact|top\s+skills|skills|technical\s+skills|certifications?|licenses?\s*(?:&|and)\s*certifications?|languages|honors?\s*(?:&|and|-)\s*awards?|publications?)$/.test(
        normHead
      )
    ) {
      inSidebarSection = true;
      continue;
    }
    if (
      /^(professional\s+summary|summary|about|objective|career\s+objective|experience|work\s+experience|professional\s+experience|education)$/.test(
        normHead
      )
    ) {
      if (normHead === "experience" || normHead === "education") break;
      inSidebarSection = false;
      continue;
    }
    if (inSidebarSection) {
      // LinkedIn PDF main column starts with Full Name + Headline after sidebar sections
      if (
        ln.includes("|") &&
        roleKeywordRe.test(ln) &&
        !/^https?:\/\//i.test(ln)
      ) {
        headline = ln;
        break;
      }
      continue;
    }
    if (
      ln.length >= 8 &&
      ln.length <= 145 &&
      !/@|https?:\/\/|linkedin\.com|github\.com|^\+?\d[\d\s-]{7,}/i.test(ln)
    ) {
      if (roleKeywordRe.test(ln)) {
        headline = ln;
        break;
      }
      if (!fallbackEduHeadline && /\b(b\.?\s*tech|m\.?\s*tech|mca|mba|graduate)\b/i.test(ln)) {
        fallbackEduHeadline = ln;
      }
    }
  }
  if (!headline && fallbackEduHeadline) {
    headline = fallbackEduHeadline;
  }

  // Walk sections to collect experience lines, education lines, currentCompany, currentDesignation, and projects
  let activeSection: "top" | "experience" | "projects" | "education" | "other" = "top";
  let currentCompany = "";
  let currentDesignation = "";
  const experienceLines: string[] = [];
  const educationLines: string[] = [];
  const projects: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    const norm = normalizeSectionHeading(ln);

    if (
      ln.length <= 65 &&
      /^(?:professional\s+experience|work\s+experience|relevant\s+experience|experience\s+summary|experience|employment\s+history|work\s+history|career\s+history|employment|internship\s+experience|internships?)$/.test(
        norm
      )
    ) {
      activeSection = "experience";
      continue;
    }
    if (
      ln.length <= 65 &&
      (/^(?:projects?|academic\s+projects?|key\s+projects?|personal\s+projects?|capstone\s+projects?|selected\s+projects?)$/.test(
        norm
      ) ||
        (norm.split(/\s+/).length <= 6 && /\bprojects?$/.test(norm)))
    ) {
      activeSection = "projects";
      continue;
    }
    if (
      ln.length <= 65 &&
      /^(?:education|academic\s+background|academics|educational\s+qualifications?|academic\s+qualifications?|education\s*(?:&|and)\s*qualifications?|qualifications|academic\s+profile|scholastic\s+record)$/.test(
        norm
      )
    ) {
      activeSection = "education";
      continue;
    }
    if (
      ln.length <= 65 &&
      (/^(?:certifications?|licenses?\s*(?:&|and)\s*certifications?|credentials?|technical\s+skills|skills|core\s+skills|key\s+skills|skills\s*(?:&|and)\s*tools|core\s+competencies|tools\s*(?:&|and)\s*technologies|achievements|awards|honors?\s*(?:&|and|-)\s*awards?|declaration|languages|hobbies|interests|references)$/.test(
        norm
      ) ||
        (norm.split(/\s+/).length <= 6 && /\b(?:skills|certifications|competencies|technologies)$/.test(norm)))
    ) {
      activeSection = "other";
      continue;
    }

    if (activeSection === "experience") {
      experienceLines.push(ln);

      if (!currentCompany && !currentDesignation) {
        const stripTrailingDateSpan = (s: string) =>
          s
            .replace(
              /\s*[|,(]?\s*(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+)?(?:19|20)\d{2}\s*(?:[-–—]|\bto\b)\s*(?:Present|Current|Now|Ongoing|Till\s*Date|(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+)?(?:19|20)\d{2})(?:\s*(?:\([^)]+\)|·\s*\d+\s*(?:yrs?|mos?)[^|]*))?\)?\s*$/i,
              ""
            )
            .trim();

        // Strip trailing date spans from candidate role/company lines before matching
        const lnNoDate = stripTrailingDateSpan(ln);

        const isValidCompanyCand = (c: string) =>
          isValidCompanyName(c) &&
          !/^(developed|built|designed|implemented|led|managed|created|worked|responsible|architected|collaborated|experience|work\s+experience|professional\s+experience)$/i.test(
            c
          ) &&
          !/[.!?]$/.test(c);

        // Pattern A: "Senior Software Engineer | Acme Corp" or "Senior Developer — Infosys"
        const pipeOrDash = lnNoDate.match(
          /^([A-Za-z][A-Za-z0-9 /&,.+#()-]{2,65}?)\s+(?:\||—|–|-|\bat\b)\s+([A-Z][A-Za-z0-9 &.,'()-]{1,65})$/
        );
        if (pipeOrDash) {
          const left = pipeOrDash[1].trim();
          const right = pipeOrDash[2].replace(/\s*\((?:19|20)\d{2}[^)]*\)\s*$/, "").trim();
          if (
            roleKeywordRe.test(left) &&
            isValidJobTitle(left) &&
            isValidCompanyCand(right) &&
            !/^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|\d|full-time|part-time)/i.test(right)
          ) {
            currentDesignation = left;
            currentCompany = right;
          } else if (roleKeywordRe.test(right) && isValidJobTitle(right) && isValidCompanyCand(left)) {
            currentCompany = left;
            currentDesignation = right;
          }
        } else {
          // Pattern B: LinkedIn style "Company Name · Full-time"
          const dotCompany = ln.match(
            /^([A-Z][A-Za-z0-9 &.,'()-]{1,55})\s*·\s*(Full-time|Internship|Contract|Part-time)/i
          );
          if (dotCompany && i >= 1) {
            const candComp = dotCompany[1].trim();
            const candDesig = lines[i - 1].slice(0, 65);
            if (isValidCompanyCand(candComp) && isValidJobTitle(candDesig)) {
              currentCompany = candComp;
              currentDesignation = candDesig;
            }
          } else if (
            // Pattern C: Multi-line header: Role on line i, Company on line i+1 (Resume) OR Company on line i-1, Role on line i, Date on line i+1 (LinkedIn PDF)
            lnNoDate.length >= 6 &&
            lnNoDate.length <= 68 &&
            roleKeywordRe.test(lnNoDate) &&
            isValidJobTitle(lnNoDate) &&
            !/[.!?]$/.test(lnNoDate) &&
            lnNoDate.split(/\s+/).length <= 8
          ) {
            const nextLnRaw = lines[i + 1] || "";
            const nextLn = stripTrailingDateSpan(nextLnRaw)
              .split(/\s*[|·]\s*/)[0]
              .trim();

            if (isValidCompanyCand(nextLn)) {
              currentDesignation = lnNoDate;
              currentCompany = nextLn;
            } else if (!nextLn && i >= 1) {
              // LinkedIn PDF order: Company on lines[i - 1], Role on lines[i], Date on lines[i + 1]
              const prevLn = stripTrailingDateSpan(lines[i - 1] || "")
                .split(/\s*[|·]\s*/)[0]
                .trim();
              if (isValidCompanyCand(prevLn)) {
                currentDesignation = lnNoDate;
                currentCompany = prevLn;
              }
            }
          }
        }
      }
    } else if (activeSection === "education") {
      educationLines.push(ln);
    } else if (activeSection === "projects") {
      if (projects.length < 6 && ln.length >= 12 && ln.length <= 180) {
        if (!/^(technologies|tech\s+stack|tools\s+used|github|link)\s*:/i.test(ln)) {
          projects.push(ln);
        }
      }
    }
  }

  // Extract education cleanly from Education section first, then fallback
  const educationItems = extractEducationItemsFromLines(lines, educationLines);
  const primaryEdu = educationItems[0];
  const cleanEdu = primaryEdu
    ? primaryEdu.school && !primaryEdu.degree.toLowerCase().includes(primaryEdu.school.toLowerCase())
      ? `${primaryEdu.degree} — ${primaryEdu.school}`.slice(0, 140)
      : primaryEdu.degree.slice(0, 140)
    : "";
  const graduationYear = primaryEdu?.year || "";

  // Compute total years of experience from BOTH explicit text AND full multi-job date spans
  const explicitExp = extractExplicitExperienceYears(text);
  const dateSpanYears = computeYearsFromDateLines(experienceLines);
  const isInternOnly =
    /\bintern\b/i.test(currentDesignation) && dateSpanYears < 1.5 && explicitExp.years < 1.5;

  let totalYearsExperience = "";
  if (!isInternOnly) {
    if (explicitExp.years > 0 && dateSpanYears >= 1) {
      // Trust the candidate's explicit career-total statement unless it is clearly a small
      // skill-level mention (e.g. "3 years in React" when multi-job history spans 7+ years).
      if (dateSpanYears >= explicitExp.years * 1.5 && dateSpanYears - explicitExp.years >= 2) {
        totalYearsExperience = formatExperienceYears(Math.floor(dateSpanYears), true);
      } else {
        totalYearsExperience = explicitExp.formatted;
      }
    } else if (explicitExp.years > 0) {
      totalYearsExperience = explicitExp.formatted;
    } else if (dateSpanYears >= 1.5) {
      totalYearsExperience = formatExperienceYears(Math.floor(dateSpanYears), true);
    }
  }

  return {
    fullName,
    headline,
    email: emailMatch ? emailMatch[0].trim() : "",
    phone: phoneMatch ? phoneMatch[0].trim() : "",
    linkedinUrl: linkedinMatch
      ? linkedinMatch[0].startsWith("http")
        ? linkedinMatch[0]
        : `https://${linkedinMatch[0]}`
      : "",
    githubUrl: githubMatch
      ? githubMatch[0].startsWith("http")
        ? githubMatch[0]
        : `https://${githubMatch[0]}`
      : "",
    trailheadUrl: trailheadMatch
      ? trailheadMatch[0].startsWith("http")
        ? trailheadMatch[0]
        : `https://${trailheadMatch[0]}`
      : "",
    education: cleanEdu,
    graduationYear,
    educationItems,
    totalYearsExperience,
    currentCompany,
    currentDesignation,
    cgpa,
    projects,
  };
}

/**
 * Infers 1–4 target roles 100% unbiasedly from the candidate's actual skills + headline.
 * NEVER outputs Salesforce unless Salesforce/Apex/LWC/SOQL is genuinely present.
 */
export function inferRolesFromSkills(skills: string[], headlineText?: string): string[] {
  const set = new Set(skills.map((s) => s.trim().toLowerCase()));
  const hl = (headlineText || "").toLowerCase();

  const scored: Array<{ role: string; score: number }> = [];
  const addRole = (role: string, score: number) => {
    if (score > 0) scored.push({ role, score });
  };

  // 1. Salesforce Ecosystem (STRICTLY gated on real Salesforce tokens)
  const sfDevHits =
    (set.has("apex") ? 4 : 0) +
    (set.has("lwc") ? 4 : 0) +
    (set.has("soql") ? 3 : 0) +
    (set.has("visualforce") ? 2 : 0) +
    (set.has("field service lightning (fsl)") ? 3 : 0) +
    (set.has("agentforce / ai") ? 2 : 0) +
    (/salesforce\s+(?:developer|architect|engineer|consultant|lead|technical)|apex|lwc/.test(hl) ? 8 : 0);
  const sfAdminHits =
    (set.has("salesforce") ? 3 : 0) +
    (set.has("salesforce admin") ? 5 : 0) +
    (set.has("flows") ? 2 : 0) +
    (set.has("sales cloud") ? 3 : 0) +
    (set.has("service cloud") ? 3 : 0) +
    (set.has("salesforce cpq") ? 2 : 0) +
    (/salesforce\s+admin/.test(hl) ? 8 : 0);

  if (sfDevHits >= 3) {
    addRole("Salesforce Developer", sfDevHits + 4);
  }
  if (
    sfAdminHits >= 3 &&
    (set.has("salesforce") ||
      set.has("salesforce admin") ||
      set.has("sales cloud") ||
      set.has("service cloud") ||
      /salesforce/.test(hl))
  ) {
    addRole("Salesforce Administrator", sfAdminHits + 2);
  }

  // 2. Frontend & Full-Stack Web
  const feHits =
    (set.has("react") ? 4 : 0) +
    (set.has("next.js") ? 4 : 0) +
    (set.has("vue") || set.has("nuxt.js") ? 4 : 0) +
    (set.has("angular") ? 4 : 0) +
    (set.has("typescript") ? 3 : 0) +
    (set.has("javascript") ? 2 : 0) +
    (set.has("tailwind css") || set.has("html/css") || set.has("redux") ? 2 : 0);
  const beWebHits =
    (set.has("node.js") ? 4 : 0) +
    (set.has("express") || set.has("nestjs") ? 3 : 0) +
    (set.has("postgresql") || set.has("mongodb") || set.has("mysql") || set.has("sql") ? 2 : 0) +
    (set.has("rest api") || set.has("graphql") ? 2 : 0);

  if (
    /full[- ]?stack/.test(hl) ||
    (feHits >= 4 &&
      (beWebHits >= 4 ||
        set.has("python") ||
        set.has("java") ||
        set.has("django") ||
        set.has("fastapi") ||
        set.has("spring boot") ||
        set.has(".net")))
  ) {
    addRole("Full Stack Developer", feHits + beWebHits + (/full[- ]?stack/.test(hl) ? 10 : 2));
  }
  if (
    feHits >= 4 ||
    /front[- ]?end|(?:react|angular|vue|ui|web)\s+(?:developer|engineer)/.test(hl)
  ) {
    addRole(
      "Frontend Engineer",
      feHits + (/front[- ]?end|(?:react|angular|vue|ui)\s+(?:developer|engineer)/.test(hl) ? 8 : 0)
    );
  }

  // 3. Java / Spring Boot Backend
  const javaHits =
    (set.has("java") ? 4 : 0) +
    (set.has("spring boot") ? 5 : 0) +
    (set.has("hibernate") ? 3 : 0) +
    (set.has("microservices") ? 3 : 0) +
    (set.has("maven") ? 1 : 0) +
    (/java\s+(?:developer|engineer|lead|architect)|spring\s*boot/.test(hl) ? 8 : 0);
  if (javaHits >= 5) {
    addRole("Java Spring Boot Developer", javaHits + 2);
  }

  // 3b. .NET / C# Backend
  const dotnetHits =
    (set.has(".net") ? 5 : 0) +
    (set.has("c#") ? 4 : 0) +
    (/(?:\.net|dotnet|c#)\s*(?:developer|engineer|architect|lead)/.test(hl) ? 8 : 0);
  if (dotnetHits >= 6) {
    addRole(".NET Developer", dotnetHits + 2);
  }

  // 4. Python / AI / ML Engineering
  const aiHits =
    (set.has("machine learning") ? 4 : 0) +
    (set.has("deep learning") ? 4 : 0) +
    (set.has("pytorch") || set.has("tensorflow") ? 4 : 0) +
    (set.has("llm / genai") || set.has("nlp") || set.has("computer vision") ? 4 : 0) +
    (set.has("scikit-learn") ? 3 : 0) +
    (/\b(?:ai|ml|machine\s+learning|data\s+scientist|genai|llm)\b/.test(hl) ? 9 : 0);
  const pyBackendHits =
    (set.has("python") ? 3 : 0) +
    (set.has("fastapi") || set.has("django") || set.has("flask") ? 4 : 0) +
    (/python\s+(?:developer|engineer)/.test(hl) ? 8 : 0);
  if (aiHits >= 4 || (set.has("python") && aiHits >= 3) || (pyBackendHits >= 6 && aiHits >= 2)) {
    addRole("Python / AI Engineer", aiHits + pyBackendHits + 3);
  } else if (pyBackendHits >= 7) {
    addRole("Python Developer", pyBackendHits + 2);
  }

  // 5. Data Engineer vs Data Analyst
  const dataEngHits =
    (set.has("spark") ? 4 : 0) +
    (set.has("kafka") ? 3 : 0) +
    (set.has("snowflake") || set.has("databricks") || set.has("bigquery") ? 4 : 0) +
    (set.has("airflow") || set.has("dbt") || set.has("etl") || set.has("hadoop") ? 4 : 0) +
    (/data\s+engineer/.test(hl) ? 10 : 0);
  if (dataEngHits >= 5) {
    addRole("Data Engineer", dataEngHits + 2);
  }

  const dataAnalystHits =
    (set.has("power bi") ? 4 : 0) +
    (set.has("tableau") || set.has("looker") ? 4 : 0) +
    (set.has("data analysis") ? 4 : 0) +
    (set.has("pandas") || set.has("numpy") ? 3 : 0) +
    (set.has("sql") ? 2 : 0) +
    (set.has("excel") || set.has("statistics") || set.has("r programming") ? 2 : 0) +
    (/data\s+(?:analyst|science|analytics)|business\s+intelligence|bi\s+(?:developer|analyst)/.test(hl) ? 10 : 0);
  if (dataAnalystHits >= 5) {
    addRole("Data Analyst", dataAnalystHits + 2);
  }

  // 6. General Backend / Software Engineer
  const backendHits =
    (set.has("node.js") || set.has("express") || set.has("nestjs") ? 4 : 0) +
    (set.has("python") || set.has("django") || set.has("fastapi") || set.has("flask") ? 4 : 0) +
    (set.has("java") || set.has("c#") || set.has(".net") || set.has("go") || set.has("rust") || set.has("c++") ? 4 : 0) +
    (set.has("postgresql") || set.has("mysql") || set.has("mongodb") || set.has("redis") || set.has("sql") ? 2 : 0) +
    (set.has("microservices") || set.has("grpc") || set.has("rest api") ? 2 : 0) +
    (/back[- ]?end/.test(hl) ? 9 : 0);
  if (/back[- ]?end/.test(hl) || (backendHits >= 5 && feHits < 4)) {
    addRole("Backend Software Engineer", backendHits + 2);
  }
  if (feHits + backendHits >= 4 || /software\s+(?:engineer|developer)|\bsde\b/.test(hl)) {
    addRole(
      "Software Engineer",
      Math.max(5, Math.round((feHits + backendHits) * 0.85)) +
        (/software\s+(?:engineer|developer)|\bsde\b/.test(hl) ? 8 : 0)
    );
  }

  // 7. Cloud / DevOps Engineer
  const devopsHits =
    (set.has("aws") || set.has("azure") || set.has("gcp") ? 3 : 0) +
    (set.has("docker") ? 3 : 0) +
    (set.has("kubernetes") ? 4 : 0) +
    (set.has("terraform") || set.has("ansible") ? 4 : 0) +
    (set.has("jenkins") || set.has("github actions") || set.has("gitlab ci") || set.has("ci/cd") || set.has("devops") ? 3 : 0) +
    (set.has("linux") || set.has("prometheus") || set.has("grafana") ? 2 : 0) +
    (/\b(?:devops|cloud\s+(?:engineer|architect)|sre|site\s+reliability)\b/.test(hl) ? 10 : 0);
  if (devopsHits >= 6) {
    addRole("Cloud / DevOps Engineer", devopsHits + 2);
  }

  // 8. QA Automation Engineer
  const qaHits =
    (set.has("selenium") ? 5 : 0) +
    (set.has("playwright") || set.has("cypress") || set.has("appium") ? 5 : 0) +
    (set.has("testing / qa") ? 4 : 0) +
    (set.has("junit") || set.has("pytest") ? 2 : 0) +
    (/\b(?:qa|sdet|quality\s+assurance|test\s+(?:engineer|lead)|automation\s+tester|software\s+tester)\b/.test(hl) ? 10 : 0);
  if (qaHits >= 5) {
    addRole("QA Automation Engineer", qaHits + 2);
  }

  // 9. Mobile App Developer
  const mobileHits =
    (set.has("react native") || set.has("flutter") ? 5 : 0) +
    (set.has("kotlin") || set.has("swift") || set.has("jetpack compose") ? 5 : 0) +
    (set.has("android") || set.has("ios") ? 4 : 0) +
    (/\b(?:mobile|android|ios|flutter|react\s+native)\s+(?:developer|engineer)\b/.test(hl) ? 10 : 0);
  if (mobileHits >= 5) {
    addRole("Mobile App Developer", mobileHits + 2);
  }

  // 10. UI/UX Designer
  const designHits =
    (set.has("figma") ? 4 : 0) +
    (set.has("ui/ux design") ? 5 : 0) +
    (/\b(?:ui\s*\/?\s*ux|ux\s+designer|ui\s+designer|product\s+designer)\b/.test(hl) ? 10 : 0);
  if (designHits >= 6) {
    addRole("UI/UX Designer", designHits + 2);
  }

  // 11. Enterprise Platforms (SAP / ServiceNow / Cybersecurity)
  if (set.has("sap") || /\bsap\s+(?:consultant|developer|abap|hana|fico|architect)\b/.test(hl)) {
    addRole("SAP Consultant", (set.has("sap") ? 6 : 0) + (/\bsap\b/.test(hl) ? 8 : 0));
  }
  if (set.has("servicenow") || /\bservicenow\b/.test(hl)) {
    addRole("ServiceNow Developer", (set.has("servicenow") ? 6 : 0) + (/\bservicenow\b/.test(hl) ? 8 : 0));
  }
  if (set.has("cybersecurity") || /\b(?:cyber\s*security|security\s+(?:engineer|analyst)|infosec|vapt)\b/.test(hl)) {
    addRole("Cybersecurity Engineer", (set.has("cybersecurity") ? 6 : 0) + (/security|vapt|infosec/.test(hl) ? 8 : 0));
  }

  // 12. Embedded / Core Engineer
  const coreHits =
    (set.has("vlsi") || set.has("embedded c") || set.has("arduino / stm32") || set.has("iot") ? 5 : 0) +
    (set.has("matlab") || set.has("autocad") || set.has("solidworks") || set.has("ansys") || set.has("plc / scada") ? 5 : 0) +
    (/\b(?:embedded|vlsi|hardware|mechanical|civil|electrical|core)\b/.test(hl) ? 7 : 0);
  if (coreHits >= 5) {
    addRole("Embedded / Core Engineer", coreHits + 2);
  }

  // 13. Product / Project / Business Roles
  if (/\b(?:product\s+manager|product\s+owner)\b/.test(hl)) {
    addRole("Product Manager", 12 + (set.has("product management") ? 4 : 0));
  }
  if (/\b(?:project\s+manager|scrum\s+master|delivery\s+manager|program\s+manager)\b/.test(hl)) {
    addRole("Project Manager / Scrum Master", 12 + (set.has("project management") || set.has("agile / scrum") ? 4 : 0));
  }
  const bizHits =
    (set.has("business analysis") || set.has("product management") ? 5 : 0) +
    (set.has("financial modeling") || set.has("accounting / tally") || set.has("digital marketing") ? 4 : 0) +
    (/\b(?:business\s+analyst|financial\s+analyst)\b/.test(hl) ? 10 : 0);
  if (bizHits >= 5) {
    addRole("Business Analyst", bizHits + 2);
  }

  scored.sort((a, b) => b.score - a.score);
  const roles = Array.from(new Set(scored.map((s) => s.role))).slice(0, 4);

  if (roles.length === 0) {
    roles.push("Software Engineer");
  }

  return roles;
}
