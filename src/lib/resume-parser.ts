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

export function extractTextFromBuffer(buffer: Buffer, filename: string): string {
  const lower = filename.toLowerCase();

  if (lower.endsWith(".txt") || lower.endsWith(".md") || lower.endsWith(".csv")) {
    return buffer.toString("utf8");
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
  if (!text || !text.trim()) return [];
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

export interface ExtractedResumeFields {
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  linkedinUrl: string;
  githubUrl: string;
  trailheadUrl: string;
  education: string;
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

export function extractStructuredFieldsFromResume(text: string): ExtractedResumeFields {
  if (!text || !text.trim()) {
    return {
      fullName: "",
      headline: "",
      email: "",
      phone: "",
      linkedinUrl: "",
      githubUrl: "",
      trailheadUrl: "",
      education: "",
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
    .filter((l) => l.length > 1);

  const fullName = extractTopHeaderName(lines);

  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = text.match(/(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}/);
  const linkedinMatch = text.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[a-zA-Z0-9_-]+/i);
  const githubMatch = text.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[a-zA-Z0-9_-]+/i);
  const trailheadMatch = text.match(
    /(?:https?:\/\/)?(?:www\.)?salesforce\.com\/trailblazer\/[a-zA-Z0-9_-]+/i
  );
  const eduMatch = text.match(
    /\b(B\.?\s*Tech|B\.?\s*E\.?|B\.?\s*Sc|B\.?\s*Com|M\.?\s*Tech|MCA|MBA|BCA|Diploma)[^.,|\n]{0,65}/i
  );

  // Extract CGPA / GPA
  const cgpaMatch =
    text.match(/\b(?:CGPA|GPA|CPI)\s*[:=\-]?\s*(\d(?:\.\d{1,2})?)(?:\s*\/\s*(?:10|4(?:\.0)?))?/i) ||
    text.match(/\b(\d\.\d{1,2})\s*\/\s*10(?:\.0)?\s*(?:CGPA|GPA)?\b/i);
  const cgpa = cgpaMatch?.[1] ? cgpaMatch[1].trim() : "";

  // Extract headline from top lines
  let headline = "";
  for (const ln of lines.slice(0, 12)) {
    if (fullName && ln.toLowerCase() === fullName.toLowerCase()) continue;
    if (
      ln.length >= 14 &&
      ln.length <= 145 &&
      !/@|https?:\/\/|linkedin\.com|github\.com|^\+?\d[\d\s-]{7,}/i.test(ln) &&
      !/^(professional\s+summary|summary|about|objective|experience|work\s+experience|education|projects|skills|technical\s+skills|certifications)$/i.test(
        ln
      ) &&
      /\b(developer|engineer|administrator|analyst|architect|specialist|consultant|scientist|intern|trainee|lead|manager|associate|designer|b\.?tech|graduate)\b/i.test(
        ln
      )
    ) {
      headline = ln;
      break;
    }
  }

  // Extract explicit years of experience ("5+ years of experience", "7+ Years Exp")
  let totalYearsExperience = "";
  const explicitYrsMatch = text
    .slice(0, 2200)
    .match(
      /\b(\d{1,2})\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:professional\s+|industry\s+|software\s+|hands-on\s+|it\s+|total\s+)?(?:experience|exp)\b/i
    );
  if (explicitYrsMatch?.[1]) {
    const yrs = parseInt(explicitYrsMatch[1], 10);
    if (yrs >= 1 && yrs <= 35) {
      totalYearsExperience = `${yrs}+ Years`;
    }
  }

  // Walk sections to extract currentCompany, currentDesignation, work-span years, and projects
  let activeSection: "top" | "experience" | "projects" | "education" | "other" = "top";
  let currentCompany = "";
  let currentDesignation = "";
  const expYearsFound: number[] = [];
  let expHasPresent = false;
  const projects: string[] = [];

  const roleKeywordRe =
    /\b(developer|engineer|administrator|admin|analyst|architect|consultant|scientist|intern|trainee|lead|specialist|manager|associate|designer)\b/i;

  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    if (/^(professional\s+experience|work\s+experience|experience|employment\s+history|internships?)$/i.test(ln)) {
      activeSection = "experience";
      continue;
    }
    if (/^(projects?|academic\s+projects?|key\s+projects?|personal\s+projects?|capstone\s+projects?)$/i.test(ln)) {
      activeSection = "projects";
      continue;
    }
    if (/^(education|academic\s+background|academics|qualifications)$/i.test(ln)) {
      activeSection = "education";
      continue;
    }
    if (/^(certifications?|licenses?\s*(?:&|and)\s*certifications?|technical\s+skills|skills|achievements|declaration)$/i.test(ln)) {
      activeSection = "other";
      continue;
    }

    if (activeSection === "experience") {
      // Collect date spans inside experience section only (never education!)
      const spanMatch = ln.match(
        /\b((?:19|20)\d{2})\s*[-–—to]+\s*(Present|Current|(?:19|20)\d{2})\b/i
      );
      if (spanMatch) {
        expYearsFound.push(parseInt(spanMatch[1], 10));
        if (/present|current/i.test(spanMatch[2])) {
          expHasPresent = true;
          expYearsFound.push(2026);
        } else {
          expYearsFound.push(parseInt(spanMatch[2], 10));
        }
      }

      if (!currentCompany && !currentDesignation) {
        // Pattern A: "Senior Software Engineer | Acme Corp" or "Frontend Intern — PixelCraft Labs (2025)"
        const pipeOrDash = ln.match(
          /^([A-Za-z][A-Za-z0-9 /&,.+#()-]{2,60}?)\s+(?:\||—|–|-|\bat\b)\s+([A-Z][A-Za-z0-9 &.,'()-]{1,60})$/
        );
        if (pipeOrDash) {
          const left = pipeOrDash[1].trim();
          const right = pipeOrDash[2].replace(/\s*\((?:19|20)\d{2}[^)]*\)\s*$/, "").trim();
          if (roleKeywordRe.test(left) && !/^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|\d)/i.test(right)) {
            currentDesignation = left;
            currentCompany = right;
          } else if (roleKeywordRe.test(right)) {
            currentCompany = left;
            currentDesignation = right;
          }
        } else {
          const dotCompany = ln.match(
            /^([A-Z][A-Za-z0-9 &.,'()-]{1,55})\s*·\s*(Full-time|Internship|Contract|Part-time)/i
          );
          if (dotCompany && i >= 1) {
            currentCompany = dotCompany[1].trim();
            currentDesignation = lines[i - 1].slice(0, 65);
          }
        }
      }
    } else if (activeSection === "projects") {
      if (projects.length < 6 && ln.length >= 12 && ln.length <= 180) {
        // Capture clean project title/summary lines
        if (!/^(technologies|tech\s+stack|tools\s+used|github|link)\s*:/i.test(ln)) {
          projects.push(ln);
        }
      }
    }
  }

  if (!totalYearsExperience && expYearsFound.length >= 2) {
    const minYr = Math.min(...expYearsFound);
    const maxYr = Math.max(...expYearsFound);
    const span = maxYr - minYr;
    // Only treat multi-year spans (>= 2 years, not short student internships) as multi-year experience
    if (span >= 2 && (expHasPresent || span <= 30) && !/\bintern\b/i.test(currentDesignation)) {
      totalYearsExperience = `${span}+ Years`;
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
    education: eduMatch ? eduMatch[0].trim() : "",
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
    (/salesforce\s+(?:developer|architect|engineer)|apex|lwc/.test(hl) ? 6 : 0);
  const sfAdminHits =
    (set.has("salesforce") ? 3 : 0) +
    (set.has("salesforce admin") ? 5 : 0) +
    (set.has("flows") ? 2 : 0) +
    (set.has("sales cloud") ? 3 : 0) +
    (set.has("service cloud") ? 3 : 0) +
    (set.has("salesforce cpq") ? 2 : 0) +
    (/salesforce\s+admin/.test(hl) ? 6 : 0);

  if (sfDevHits >= 3) {
    addRole("Salesforce Developer", sfDevHits + 4);
  }
  if (sfAdminHits >= 3 && (set.has("salesforce") || set.has("salesforce admin") || set.has("sales cloud") || set.has("service cloud") || /salesforce/.test(hl))) {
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
    (feHits >= 4 && (beWebHits >= 4 || set.has("python") || set.has("java") || set.has("django") || set.has("fastapi") || set.has("spring boot")))
  ) {
    addRole("Full Stack Developer", feHits + beWebHits + (/full[- ]?stack/.test(hl) ? 8 : 2));
  }
  if (feHits >= 4 || /front[- ]?end|react\s+developer|ui\s+engineer/.test(hl)) {
    addRole("Frontend Engineer", feHits + (/front[- ]?end|react/.test(hl) ? 6 : 0));
  }

  // 3. Java / Spring Boot Backend
  const javaHits =
    (set.has("java") ? 4 : 0) +
    (set.has("spring boot") ? 5 : 0) +
    (set.has("hibernate") ? 3 : 0) +
    (set.has("microservices") ? 3 : 0) +
    (set.has("maven") ? 1 : 0) +
    (/java\s+(?:developer|engineer)|spring\s*boot/.test(hl) ? 6 : 0);
  if (javaHits >= 5) {
    addRole("Java Spring Boot Developer", javaHits + 2);
  }

  // 4. Python / AI / ML Engineering
  const aiHits =
    (set.has("machine learning") ? 4 : 0) +
    (set.has("deep learning") ? 4 : 0) +
    (set.has("pytorch") || set.has("tensorflow") ? 4 : 0) +
    (set.has("llm / genai") || set.has("nlp") || set.has("computer vision") ? 4 : 0) +
    (set.has("scikit-learn") ? 3 : 0) +
    (/\b(?:ai|ml|machine\s+learning|data\s+scientist)\b/.test(hl) ? 7 : 0);
  const pyBackendHits =
    (set.has("python") ? 3 : 0) +
    (set.has("fastapi") || set.has("django") || set.has("flask") ? 4 : 0);
  if (aiHits >= 4 || (set.has("python") && aiHits >= 3) || (pyBackendHits >= 6 && aiHits >= 2)) {
    addRole("Python / AI Engineer", aiHits + pyBackendHits + 3);
  }

  // 5. Data Engineer vs Data Analyst
  const dataEngHits =
    (set.has("spark") ? 4 : 0) +
    (set.has("kafka") ? 3 : 0) +
    (set.has("snowflake") || set.has("databricks") || set.has("bigquery") ? 4 : 0) +
    (set.has("airflow") || set.has("dbt") || set.has("etl") || set.has("hadoop") ? 4 : 0) +
    (/data\s+engineer/.test(hl) ? 8 : 0);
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
    (/data\s+(?:analyst|science|analytics)|business\s+intelligence/.test(hl) ? 8 : 0);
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
    (/back[- ]?end/.test(hl) ? 7 : 0);
  if (/back[- ]?end/.test(hl) || (backendHits >= 5 && feHits < 4)) {
    addRole("Backend Software Engineer", backendHits + 2);
  }
  if (feHits + backendHits >= 4 || /software\s+(?:engineer|developer)|sde/.test(hl)) {
    addRole("Software Engineer", Math.max(5, Math.round((feHits + backendHits) * 0.85)) + (/software\s+(?:engineer|developer)|sde/.test(hl) ? 6 : 0));
  }

  // 7. Cloud / DevOps Engineer
  const devopsHits =
    (set.has("aws") || set.has("azure") || set.has("gcp") ? 3 : 0) +
    (set.has("docker") ? 3 : 0) +
    (set.has("kubernetes") ? 4 : 0) +
    (set.has("terraform") || set.has("ansible") ? 4 : 0) +
    (set.has("jenkins") || set.has("github actions") || set.has("gitlab ci") || set.has("ci/cd") || set.has("devops") ? 3 : 0) +
    (set.has("linux") || set.has("prometheus") || set.has("grafana") ? 2 : 0) +
    (/\b(?:devops|cloud\s+engineer|sre|site\s+reliability)\b/.test(hl) ? 8 : 0);
  if (devopsHits >= 6) {
    addRole("Cloud / DevOps Engineer", devopsHits + 2);
  }

  // 8. QA Automation Engineer
  const qaHits =
    (set.has("selenium") ? 5 : 0) +
    (set.has("playwright") || set.has("cypress") || set.has("appium") ? 5 : 0) +
    (set.has("testing / qa") ? 4 : 0) +
    (set.has("junit") || set.has("pytest") ? 2 : 0) +
    (/\b(?:qa|sdet|quality\s+assurance|test\s+engineer)\b/.test(hl) ? 8 : 0);
  if (qaHits >= 5) {
    addRole("QA Automation Engineer", qaHits + 2);
  }

  // 9. Mobile App Developer
  const mobileHits =
    (set.has("react native") || set.has("flutter") ? 5 : 0) +
    (set.has("kotlin") || set.has("swift") || set.has("jetpack compose") ? 5 : 0) +
    (set.has("android") || set.has("ios") ? 4 : 0) +
    (/\b(?:mobile|android|ios|flutter|react\s+native)\s+(?:developer|engineer)\b/.test(hl) ? 8 : 0);
  if (mobileHits >= 5) {
    addRole("Mobile App Developer", mobileHits + 2);
  }

  // 10. Embedded / Core Engineer
  const coreHits =
    (set.has("vlsi") || set.has("embedded c") || set.has("arduino / stm32") || set.has("iot") ? 5 : 0) +
    (set.has("matlab") || set.has("autocad") || set.has("solidworks") || set.has("ansys") || set.has("plc / scada") ? 5 : 0) +
    (/\b(?:embedded|vlsi|hardware|mechanical|civil|electrical|core)\b/.test(hl) ? 7 : 0);
  if (coreHits >= 5) {
    addRole("Embedded / Core Engineer", coreHits + 2);
  }

  // 11. Business / Product Analyst
  const bizHits =
    (set.has("business analysis") || set.has("product management") ? 5 : 0) +
    (set.has("financial modeling") || set.has("accounting / tally") || set.has("digital marketing") ? 4 : 0) +
    (/\b(?:business\s+analyst|product\s+manager|financial\s+analyst)\b/.test(hl) ? 8 : 0);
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
