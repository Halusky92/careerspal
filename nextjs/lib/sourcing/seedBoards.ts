import type { SupabaseClient } from "@supabase/supabase-js";

/** Mid-market ATS boards — not the employers we want to convert to paid listings. */
export const SOURCING_SEED_BOARDS = [
  {
    displayName: "Checkr",
    sourceType: "greenhouse" as const,
    atsIdentifier: "checkr",
    baseUrl: "https://boards.greenhouse.io/checkr",
    website: "https://www.checkr.com",
  },
  {
    displayName: "Pendo",
    sourceType: "greenhouse" as const,
    atsIdentifier: "pendo",
    baseUrl: "https://boards.greenhouse.io/pendo",
    website: "https://www.pendo.io",
  },
  {
    displayName: "Gusto",
    sourceType: "greenhouse" as const,
    atsIdentifier: "gusto",
    baseUrl: "https://boards.greenhouse.io/gusto",
    website: "https://gusto.com",
  },
  {
    displayName: "GitLab",
    sourceType: "greenhouse" as const,
    atsIdentifier: "gitlab",
    baseUrl: "https://boards.greenhouse.io/gitlab",
    website: "https://about.gitlab.com",
  },
  {
    displayName: "Cloudflare",
    sourceType: "greenhouse" as const,
    atsIdentifier: "cloudflare",
    baseUrl: "https://boards.greenhouse.io/cloudflare",
    website: "https://www.cloudflare.com",
  },
  {
    displayName: "Datadog",
    sourceType: "greenhouse" as const,
    atsIdentifier: "datadog",
    baseUrl: "https://boards.greenhouse.io/datadog",
    website: "https://www.datadoghq.com",
  },
  {
    displayName: "Sentry",
    sourceType: "ashby" as const,
    atsIdentifier: "sentry",
    baseUrl: "https://jobs.ashbyhq.com/sentry",
    website: "https://sentry.io",
  },
  {
    displayName: "Asana",
    sourceType: "greenhouse" as const,
    atsIdentifier: "asana",
    baseUrl: "https://boards.greenhouse.io/asana",
    website: "https://asana.com",
  },
  {
    displayName: "Airtable",
    sourceType: "greenhouse" as const,
    atsIdentifier: "airtable",
    baseUrl: "https://boards.greenhouse.io/airtable",
    website: "https://www.airtable.com",
  },
  {
    displayName: "Figma",
    sourceType: "greenhouse" as const,
    atsIdentifier: "figma",
    baseUrl: "https://boards.greenhouse.io/figma",
    website: "https://www.figma.com",
  },
  {
    displayName: "HubSpot",
    sourceType: "greenhouse" as const,
    atsIdentifier: "hubspotjobs",
    baseUrl: "https://boards.greenhouse.io/hubspotjobs",
    website: "https://www.hubspot.com",
  },
  {
    displayName: "Intercom",
    sourceType: "greenhouse" as const,
    atsIdentifier: "intercom",
    baseUrl: "https://boards.greenhouse.io/intercom",
    website: "https://www.intercom.com",
  },
  {
    displayName: "Grafana Labs",
    sourceType: "greenhouse" as const,
    atsIdentifier: "grafanalabs",
    baseUrl: "https://boards.greenhouse.io/grafanalabs",
    website: "https://grafana.com",
  },
  {
    displayName: "Navan",
    sourceType: "greenhouse" as const,
    atsIdentifier: "tripactions",
    baseUrl: "https://boards.greenhouse.io/tripactions",
    website: "https://navan.com",
  },
  {
    displayName: "Affirm",
    sourceType: "greenhouse" as const,
    atsIdentifier: "affirm",
    baseUrl: "https://boards.greenhouse.io/affirm",
    website: "https://www.affirm.com",
  },
  {
    displayName: "Kraken",
    sourceType: "ashby" as const,
    atsIdentifier: "kraken.com",
    baseUrl: "https://jobs.ashbyhq.com/kraken.com",
    website: "https://kraken.com",
  },
  {
    displayName: "Headway",
    sourceType: "ashby" as const,
    atsIdentifier: "headway",
    baseUrl: "https://jobs.ashbyhq.com/headway",
    website: "https://headway.co",
  },
  {
    displayName: "Payward",
    sourceType: "ashby" as const,
    atsIdentifier: "Payward",
    baseUrl: "https://jobs.ashbyhq.com/Payward",
    website: "https://payward.com",
  },
  {
    displayName: "ClickHouse",
    sourceType: "ashby" as const,
    atsIdentifier: "clickhouse",
    baseUrl: "https://jobs.ashbyhq.com/clickhouse",
    website: "https://clickhouse.com",
  },
  {
    displayName: "Snowflake",
    sourceType: "ashby" as const,
    atsIdentifier: "snowflake",
    baseUrl: "https://jobs.ashbyhq.com/snowflake",
    website: "https://snowflake.com",
  },
  {
    displayName: "The Suite",
    sourceType: "ashby" as const,
    atsIdentifier: "the-suite",
    baseUrl: "https://jobs.ashbyhq.com/the-suite",
    website: "https://thesuite.com",
  },
  {
    displayName: "FAR.AI",
    sourceType: "ashby" as const,
    atsIdentifier: "far.ai",
    baseUrl: "https://jobs.ashbyhq.com/far.ai",
    website: "https://far.ai",
  },
  {
    displayName: "NetBox Labs",
    sourceType: "ashby" as const,
    atsIdentifier: "netboxlabs",
    baseUrl: "https://jobs.ashbyhq.com/netboxlabs",
    website: "https://netboxlabs.com",
  },
  {
    displayName: "Juniper Square",
    sourceType: "ashby" as const,
    atsIdentifier: "junipersquare",
    baseUrl: "https://jobs.ashbyhq.com/junipersquare",
    website: "https://junipersquare.com",
  },
  {
    displayName: "Tailscale",
    sourceType: "greenhouse" as const,
    atsIdentifier: "tailscale",
    baseUrl: "https://boards.greenhouse.io/tailscale",
    website: null,
  },
  {
    displayName: "Brightwheel",
    sourceType: "ashby" as const,
    atsIdentifier: "brightwheel",
    baseUrl: "https://jobs.ashbyhq.com/brightwheel",
    website: "https://mybrightwheel.com",
  },
  {
    displayName: "Commure",
    sourceType: "ashby" as const,
    atsIdentifier: "commure",
    baseUrl: "https://jobs.ashbyhq.com/commure",
    website: "https://www.commure.com",
  },
  {
    displayName: "Samsara",
    sourceType: "greenhouse" as const,
    atsIdentifier: "samsara",
    baseUrl: "https://boards.greenhouse.io/samsara",
    website: "https://www.samsara.com",
  },
  {
    displayName: "Dropbox",
    sourceType: "greenhouse" as const,
    atsIdentifier: "dropbox",
    baseUrl: "https://boards.greenhouse.io/dropbox",
    website: "https://www.dropbox.com",
  },
  {
    displayName: "Twist Bioscience",
    sourceType: "greenhouse" as const,
    atsIdentifier: "twistbioscience",
    baseUrl: "https://boards.greenhouse.io/twistbioscience",
    website: "https://www.twistbioscience.com",
  },
  {
    displayName: "Instructure",
    sourceType: "ashby" as const,
    atsIdentifier: "instructure",
    baseUrl: "https://jobs.ashbyhq.com/instructure",
    website: "https://instructure.com",
  },
  {
    displayName: "Revolution Medicines",
    sourceType: "greenhouse" as const,
    atsIdentifier: "revolutionmedicines",
    baseUrl: "https://boards.greenhouse.io/revolutionmedicines",
    website: "https://www.revmed.com",
  },
  {
    displayName: "IonQ",
    sourceType: "greenhouse" as const,
    atsIdentifier: "ionq",
    baseUrl: "https://boards.greenhouse.io/ionq",
    website: "https://ionq.com",
  },
  {
    displayName: "Waymo",
    sourceType: "greenhouse" as const,
    atsIdentifier: "waymo",
    baseUrl: "https://boards.greenhouse.io/waymo",
    website: "https://waymo.com",
  },
  {
    displayName: "Versapay",
    sourceType: "lever" as const,
    atsIdentifier: "versapay",
    baseUrl: "https://jobs.lever.co/versapay",
    website: null,
  },
  {
    displayName: "Airbnb",
    sourceType: "greenhouse" as const,
    atsIdentifier: "airbnb",
    baseUrl: "https://boards.greenhouse.io/airbnb",
    website: "https://www.airbnb.com",
  },
  {
    displayName: "Ethena",
    sourceType: "lever" as const,
    atsIdentifier: "ethena",
    baseUrl: "https://jobs.lever.co/ethena",
    website: null,
  },
  {
    displayName: "PermitFlow",
    sourceType: "ashby" as const,
    atsIdentifier: "permitflow",
    baseUrl: "https://jobs.ashbyhq.com/permitflow",
    website: "https://permitflow.com",
  },
  {
    displayName: "Verint",
    sourceType: "ashby" as const,
    atsIdentifier: "verint",
    baseUrl: "https://jobs.ashbyhq.com/verint",
    website: "https://verint.com",
  },
  {
    displayName: "Wellnecity",
    sourceType: "ashby" as const,
    atsIdentifier: "wellnecity",
    baseUrl: "https://jobs.ashbyhq.com/wellnecity",
    website: "https://wellnecity.com",
  },
  {
    displayName: "MacroHealth",
    sourceType: "ashby" as const,
    atsIdentifier: "macrohealth",
    baseUrl: "https://jobs.ashbyhq.com/macrohealth",
    website: "https://macrohealth.com",
  },
  {
    displayName: "Tebra",
    sourceType: "greenhouse" as const,
    atsIdentifier: "tebra",
    baseUrl: "https://boards.greenhouse.io/tebra",
    website: null,
  },
  {
    displayName: "Later",
    sourceType: "greenhouse" as const,
    atsIdentifier: "later",
    baseUrl: "https://boards.greenhouse.io/later",
    website: null,
  },
  {
    displayName: "Cin7",
    sourceType: "lever" as const,
    atsIdentifier: "cin7",
    baseUrl: "https://jobs.lever.co/cin7",
    website: null,
  },
  {
    displayName: "Coupa",
    sourceType: "lever" as const,
    atsIdentifier: "coupa",
    baseUrl: "https://jobs.lever.co/coupa",
    website: null,
  },
  {
    displayName: "Mural",
    sourceType: "ashby" as const,
    atsIdentifier: "mural",
    baseUrl: "https://jobs.ashbyhq.com/mural",
    website: "https://mural.co",
  },
  {
    displayName: "Rescale",
    sourceType: "ashby" as const,
    atsIdentifier: "rescale",
    baseUrl: "https://jobs.ashbyhq.com/rescale",
    website: "https://rescale.com",
  },
  {
    displayName: "Qventus",
    sourceType: "greenhouse" as const,
    atsIdentifier: "qventus",
    baseUrl: "https://boards.greenhouse.io/qventus",
    website: null,
  },
  {
    displayName: "Harvey",
    sourceType: "ashby" as const,
    atsIdentifier: "harvey",
    baseUrl: "https://jobs.ashbyhq.com/harvey",
    website: "https://harvey.ai",
  },
  {
    displayName: "Owner.com",
    sourceType: "ashby" as const,
    atsIdentifier: "owner",
    baseUrl: "https://jobs.ashbyhq.com/owner",
    website: "https://owner.com",
  },
  {
    displayName: "Scout AI",
    sourceType: "ashby" as const,
    atsIdentifier: "scout-ai",
    baseUrl: "https://jobs.ashbyhq.com/scout-ai",
    website: "https://scoutco.ai",
  },
  {
    displayName: "Cerebras Systems",
    sourceType: "ashby" as const,
    atsIdentifier: "cerebras",
    baseUrl: "https://jobs.ashbyhq.com/cerebras",
    website: "https://cerebras.ai",
  },
  {
    displayName: "DoorDash USA",
    sourceType: "greenhouse" as const,
    atsIdentifier: "doordashusa",
    baseUrl: "https://boards.greenhouse.io/doordashusa",
    website: null,
  },
  {
    displayName: "Auror",
    sourceType: "ashby" as const,
    atsIdentifier: "auror",
    baseUrl: "https://jobs.ashbyhq.com/auror",
    website: "https://auror.co",
  },
  {
    displayName: "OpenRouter",
    sourceType: "ashby" as const,
    atsIdentifier: "openrouter",
    baseUrl: "https://jobs.ashbyhq.com/openrouter",
    website: "https://openrouter.ai",
  },
  {
    displayName: "Stitch Fix",
    sourceType: "greenhouse" as const,
    atsIdentifier: "stitchfix",
    baseUrl: "https://boards.greenhouse.io/stitchfix",
    website: null,
  },
  {
    displayName: "Dandelion Health Inc",
    sourceType: "ashby" as const,
    atsIdentifier: "dandelionhealth",
    baseUrl: "https://jobs.ashbyhq.com/dandelionhealth",
    website: "https://dandelionhealth.ai",
  },
  {
    displayName: "Practice Better",
    sourceType: "greenhouse" as const,
    atsIdentifier: "practicebetter",
    baseUrl: "https://boards.greenhouse.io/practicebetter",
    website: null,
  },
  {
    displayName: "AssetWatch, Inc.",
    sourceType: "greenhouse" as const,
    atsIdentifier: "assetwatch",
    baseUrl: "https://boards.greenhouse.io/assetwatch",
    website: null,
  },
  {
    displayName: "Immunovant",
    sourceType: "greenhouse" as const,
    atsIdentifier: "imvtcorporation",
    baseUrl: "https://boards.greenhouse.io/imvtcorporation",
    website: null,
  },
  {
    displayName: "Lyra Health",
    sourceType: "lever" as const,
    atsIdentifier: "lyrahealth",
    baseUrl: "https://jobs.lever.co/lyrahealth",
    website: null,
  },
  {
    displayName: "Newsela",
    sourceType: "greenhouse" as const,
    atsIdentifier: "newsela",
    baseUrl: "https://boards.greenhouse.io/newsela",
    website: null,
  },
  {
    displayName: "Plancraft",
    sourceType: "ashby" as const,
    atsIdentifier: "plancraft",
    baseUrl: "https://jobs.ashbyhq.com/plancraft",
    website: "https://plancraft.com",
  },
  {
    displayName: "Mercer Advisors",
    sourceType: "greenhouse" as const,
    atsIdentifier: "merceradvisors",
    baseUrl: "https://boards.greenhouse.io/merceradvisors",
    website: null,
  },
  {
    displayName: "Atlas Air",
    sourceType: "greenhouse" as const,
    atsIdentifier: "atlasair",
    baseUrl: "https://boards.greenhouse.io/atlasair",
    website: null,
  },
  {
    displayName: "Box",
    sourceType: "greenhouse" as const,
    atsIdentifier: "boxinc",
    baseUrl: "https://boards.greenhouse.io/boxinc",
    website: null,
  },
  {
    displayName: "Brex",
    sourceType: "greenhouse" as const,
    atsIdentifier: "brex",
    baseUrl: "https://boards.greenhouse.io/brex",
    website: null,
  },
  {
    displayName: "Datavant",
    sourceType: "greenhouse" as const,
    atsIdentifier: "datavant2",
    baseUrl: "https://boards.greenhouse.io/datavant2",
    website: null,
  },
  {
    displayName: "Fivetran",
    sourceType: "greenhouse" as const,
    atsIdentifier: "fivetran",
    baseUrl: "https://boards.greenhouse.io/fivetran",
    website: null,
  },
  {
    displayName: "HelloFresh",
    sourceType: "greenhouse" as const,
    atsIdentifier: "hellofresh",
    baseUrl: "https://boards.greenhouse.io/hellofresh",
    website: null,
  },
  {
    displayName: "ID.me",
    sourceType: "greenhouse" as const,
    atsIdentifier: "idme",
    baseUrl: "https://boards.greenhouse.io/idme",
    website: null,
  },
  {
    displayName: "InMobi",
    sourceType: "greenhouse" as const,
    atsIdentifier: "inmobi",
    baseUrl: "https://boards.greenhouse.io/inmobi",
    website: null,
  },
  {
    displayName: "Instacart",
    sourceType: "greenhouse" as const,
    atsIdentifier: "instacart",
    baseUrl: "https://boards.greenhouse.io/instacart",
    website: null,
  },
  {
    displayName: "Lifted",
    sourceType: "greenhouse" as const,
    atsIdentifier: "lifted",
    baseUrl: "https://boards.greenhouse.io/lifted",
    website: null,
  },
  {
    displayName: "Mesh",
    sourceType: "greenhouse" as const,
    atsIdentifier: "mesh",
    baseUrl: "https://boards.greenhouse.io/mesh",
    website: null,
  },
  {
    displayName: "Monzo",
    sourceType: "greenhouse" as const,
    atsIdentifier: "monzoreferrals",
    baseUrl: "https://boards.greenhouse.io/monzoreferrals",
    website: null,
  },
  {
    displayName: "PubMatic",
    sourceType: "greenhouse" as const,
    atsIdentifier: "pubmatic",
    baseUrl: "https://boards.greenhouse.io/pubmatic",
    website: null,
  },
  {
    displayName: "SpaceX",
    sourceType: "greenhouse" as const,
    atsIdentifier: "spacex",
    baseUrl: "https://boards.greenhouse.io/spacex",
    website: null,
  },
  {
    displayName: "Vercel",
    sourceType: "greenhouse" as const,
    atsIdentifier: "vercel",
    baseUrl: "https://boards.greenhouse.io/vercel",
    website: null,
  },
  {
    displayName: "Verve",
    sourceType: "greenhouse" as const,
    atsIdentifier: "verve",
    baseUrl: "https://boards.greenhouse.io/verve",
    website: null,
  },
  {
    displayName: "Zscaler",
    sourceType: "greenhouse" as const,
    atsIdentifier: "zscaler",
    baseUrl: "https://boards.greenhouse.io/zscaler",
    website: null,
  },
  {
    displayName: "Omnidian",
    sourceType: "lever" as const,
    atsIdentifier: "omnidian",
    baseUrl: "https://jobs.lever.co/omnidian",
    website: null,
  },
  {
    displayName: "Canvas Medical",
    sourceType: "lever" as const,
    atsIdentifier: "canvasmedical",
    baseUrl: "https://jobs.lever.co/canvasmedical",
    website: null,
  },
  {
    displayName: "Cloudforce",
    sourceType: "lever" as const,
    atsIdentifier: "go-cloudforce",
    baseUrl: "https://jobs.lever.co/go-cloudforce",
    website: null,
  },
  {
    displayName: "Metergy Solutions",
    sourceType: "lever" as const,
    atsIdentifier: "metergysolutions",
    baseUrl: "https://jobs.lever.co/metergysolutions",
    website: null,
  },
  {
    displayName: "Mythic",
    sourceType: "lever" as const,
    atsIdentifier: "mythic-ai.com",
    baseUrl: "https://jobs.lever.co/mythic-ai.com",
    website: null,
  },
  {
    displayName: "Zensurance",
    sourceType: "lever" as const,
    atsIdentifier: "zensurance",
    baseUrl: "https://jobs.lever.co/zensurance",
    website: null,
  },
  {
    displayName: "Acumatica",
    sourceType: "smartrecruiters" as const,
    atsIdentifier: "Acumatica",
    baseUrl: "https://jobs.smartrecruiters.com/Acumatica",
    website: null,
  },
  {
    displayName: "Bertelsmann",
    sourceType: "smartrecruiters" as const,
    atsIdentifier: "bertelsmann-jobs",
    baseUrl: "https://jobs.smartrecruiters.com/bertelsmann-jobs",
    website: null,
  },
  {
    displayName: "SAP",
    sourceType: "smartrecruiters" as const,
    atsIdentifier: "sapitbusinesssysteme",
    baseUrl: "https://jobs.smartrecruiters.com/sapitbusinesssysteme",
    website: null,
  },
  {
    displayName: "Vatica Health",
    sourceType: "workable" as const,
    atsIdentifier: "vatica-health",
    baseUrl: "https://apply.workable.com/vatica-health",
    website: null,
  },
  {
    displayName: "Gainsight",
    sourceType: "ashby" as const,
    atsIdentifier: "gainsight",
    baseUrl: "https://jobs.ashbyhq.com/gainsight",
    website: "https://gainsight.com",
  },
  {
    displayName: "Credo.AI",
    sourceType: "ashby" as const,
    atsIdentifier: "credo.ai",
    baseUrl: "https://jobs.ashbyhq.com/credo.ai",
    website: "https://credo.ai",
  },
  {
    displayName: "Latent",
    sourceType: "ashby" as const,
    atsIdentifier: "latent",
    baseUrl: "https://jobs.ashbyhq.com/latent",
    website: null,
  },
  {
    displayName: "NerdWallet",
    sourceType: "ashby" as const,
    atsIdentifier: "nerdwallet",
    baseUrl: "https://jobs.ashbyhq.com/nerdwallet",
    website: "https://www.nerdwallet.com",
  },
  {
    displayName: "Perplexity",
    sourceType: "ashby" as const,
    atsIdentifier: "Perplexity",
    baseUrl: "https://jobs.ashbyhq.com/Perplexity",
    website: "https://www.perplexity.ai",
  },
  {
    displayName: "Spring Health",
    sourceType: "ashby" as const,
    atsIdentifier: "deaa6ad2-d184-436b-b69e-17f761da1d94",
    baseUrl: "https://jobs.ashbyhq.com/deaa6ad2-d184-436b-b69e-17f761da1d94",
    website: null,
  },
  {
    displayName: "Lightspeed Commerce, Inc.",
    sourceType: "ashby" as const,
    atsIdentifier: "lightspeedhq",
    baseUrl: "https://jobs.ashbyhq.com/lightspeedhq",
    website: null,
  },
  {
    displayName: "Onebrief",
    sourceType: "ashby" as const,
    atsIdentifier: "onebrief",
    baseUrl: "https://jobs.ashbyhq.com/onebrief",
    website: null,
  },
  {
    displayName: "Pebl",
    sourceType: "ashby" as const,
    atsIdentifier: "pebl",
    baseUrl: "https://jobs.ashbyhq.com/pebl",
    website: null,
  },
  {
    displayName: "Savvy",
    sourceType: "ashby" as const,
    atsIdentifier: "savvy",
    baseUrl: "https://jobs.ashbyhq.com/savvy",
    website: null,
  },
  {
    displayName: "Kong",
    sourceType: "ashby" as const,
    atsIdentifier: "kong",
    baseUrl: "https://jobs.ashbyhq.com/kong",
    website: "https://konghq.com",
  },
  {
    displayName: "Valon",
    sourceType: "ashby" as const,
    atsIdentifier: "Valon",
    baseUrl: "https://jobs.ashbyhq.com/Valon",
    website: "https://valon.com",
  },
  {
    displayName: "Hinge Health",
    sourceType: "ashby" as const,
    atsIdentifier: "hinge-health",
    baseUrl: "https://jobs.ashbyhq.com/hinge-health",
    website: "https://www.hingehealth.com",
  },
  {
    displayName: "Tekion",
    sourceType: "ashby" as const,
    atsIdentifier: "tekion",
    baseUrl: "https://jobs.ashbyhq.com/tekion",
    website: "https://tekion.com",
  },
  {
    displayName: "OpenAI",
    sourceType: "ashby" as const,
    atsIdentifier: "openai",
    baseUrl: "https://jobs.ashbyhq.com/openai",
    website: "https://openai.com",
  },
  {
    displayName: "Transfr",
    sourceType: "ashby" as const,
    atsIdentifier: "Transfr",
    baseUrl: "https://jobs.ashbyhq.com/Transfr",
    website: null,
  },
  {
    displayName: "Whippy",
    sourceType: "ashby" as const,
    atsIdentifier: "whippy",
    baseUrl: "https://jobs.ashbyhq.com/whippy",
    website: null,
  },
  {
    displayName: "Hightouch",
    sourceType: "ashby" as const,
    atsIdentifier: "hightouch-inc",
    baseUrl: "https://jobs.ashbyhq.com/hightouch-inc",
    website: "https://hightouch.com",
  },
  {
    displayName: "Ramp",
    sourceType: "ashby" as const,
    atsIdentifier: "ramp",
    baseUrl: "https://jobs.ashbyhq.com/ramp",
    website: "https://ramp.com",
  },
  {
    displayName: "Oscilar",
    sourceType: "ashby" as const,
    atsIdentifier: "oscilar",
    baseUrl: "https://jobs.ashbyhq.com/oscilar",
    website: "https://oscilar.com",
  },
  {
    displayName: "Augurai",
    sourceType: "ashby" as const,
    atsIdentifier: "augurai",
    baseUrl: "https://jobs.ashbyhq.com/augurai",
    website: "https://augurai.net",
  },
  {
    displayName: "Clay",
    sourceType: "ashby" as const,
    atsIdentifier: "claylabs",
    baseUrl: "https://jobs.ashbyhq.com/claylabs",
    website: "https://www.clay.com",
  },
  {
    displayName: "1mind",
    sourceType: "ashby" as const,
    atsIdentifier: "1mind",
    baseUrl: "https://jobs.ashbyhq.com/1mind",
    website: null,
  },
  {
    displayName: "Abby Care",
    sourceType: "ashby" as const,
    atsIdentifier: "abby-care",
    baseUrl: "https://jobs.ashbyhq.com/abby-care",
    website: null,
  },
  {
    displayName: "Abridge",
    sourceType: "ashby" as const,
    atsIdentifier: "abridge",
    baseUrl: "https://jobs.ashbyhq.com/abridge",
    website: null,
  },
  {
    displayName: "Airwallex",
    sourceType: "ashby" as const,
    atsIdentifier: "airwallex",
    baseUrl: "https://jobs.ashbyhq.com/airwallex",
    website: null,
  },
  {
    displayName: "Alpaca Health",
    sourceType: "ashby" as const,
    atsIdentifier: "alpacahealth",
    baseUrl: "https://jobs.ashbyhq.com/alpacahealth",
    website: null,
  },
  {
    displayName: "Ambience Healthcare",
    sourceType: "ashby" as const,
    atsIdentifier: "ambiencehealthcare",
    baseUrl: "https://jobs.ashbyhq.com/ambiencehealthcare",
    website: null,
  },
  {
    displayName: "Assort Health",
    sourceType: "ashby" as const,
    atsIdentifier: "assorthealth",
    baseUrl: "https://jobs.ashbyhq.com/assorthealth",
    website: null,
  },
  {
    displayName: "Basis AI",
    sourceType: "ashby" as const,
    atsIdentifier: "basis-ai",
    baseUrl: "https://jobs.ashbyhq.com/basis-ai",
    website: null,
  },
  {
    displayName: "Birdie",
    sourceType: "ashby" as const,
    atsIdentifier: "birdie",
    baseUrl: "https://jobs.ashbyhq.com/birdie",
    website: null,
  },
  {
    displayName: "BusPatrol",
    sourceType: "ashby" as const,
    atsIdentifier: "buspatrol",
    baseUrl: "https://jobs.ashbyhq.com/buspatrol",
    website: null,
  },
  {
    displayName: "Code Metal",
    sourceType: "ashby" as const,
    atsIdentifier: "code-metal",
    baseUrl: "https://jobs.ashbyhq.com/code-metal",
    website: null,
  },
  {
    displayName: "CreatorIQ",
    sourceType: "ashby" as const,
    atsIdentifier: "creatoriq",
    baseUrl: "https://jobs.ashbyhq.com/creatoriq",
    website: null,
  },
  {
    displayName: "DailyPay",
    sourceType: "ashby" as const,
    atsIdentifier: "dailypay",
    baseUrl: "https://jobs.ashbyhq.com/dailypay",
    website: null,
  },
  {
    displayName: "Docebo",
    sourceType: "ashby" as const,
    atsIdentifier: "docebo",
    baseUrl: "https://jobs.ashbyhq.com/docebo",
    website: null,
  },
  {
    displayName: "Doctronic",
    sourceType: "ashby" as const,
    atsIdentifier: "doctronic",
    baseUrl: "https://jobs.ashbyhq.com/doctronic",
    website: null,
  },
  {
    displayName: "Duet",
    sourceType: "ashby" as const,
    atsIdentifier: "duet",
    baseUrl: "https://jobs.ashbyhq.com/duet",
    website: null,
  },
  {
    displayName: "Float",
    sourceType: "ashby" as const,
    atsIdentifier: "float",
    baseUrl: "https://jobs.ashbyhq.com/float",
    website: null,
  },
  {
    displayName: "Flox",
    sourceType: "ashby" as const,
    atsIdentifier: "flox",
    baseUrl: "https://jobs.ashbyhq.com/flox",
    website: null,
  },
  {
    displayName: "Fullstory",
    sourceType: "ashby" as const,
    atsIdentifier: "fullstory",
    baseUrl: "https://jobs.ashbyhq.com/fullstory",
    website: null,
  },
  {
    displayName: "Handshake",
    sourceType: "ashby" as const,
    atsIdentifier: "handshake",
    baseUrl: "https://jobs.ashbyhq.com/handshake",
    website: null,
  },
  {
    displayName: "Miovision",
    sourceType: "ashby" as const,
    atsIdentifier: "miovision",
    baseUrl: "https://jobs.ashbyhq.com/miovision",
    website: null,
  },
  {
    displayName: "Nevis Wealth",
    sourceType: "ashby" as const,
    atsIdentifier: "nevis",
    baseUrl: "https://jobs.ashbyhq.com/nevis",
    website: null,
  },
  {
    displayName: "Omni",
    sourceType: "ashby" as const,
    atsIdentifier: "omni",
    baseUrl: "https://jobs.ashbyhq.com/omni",
    website: null,
  },
  {
    displayName: "Outset",
    sourceType: "ashby" as const,
    atsIdentifier: "outset",
    baseUrl: "https://jobs.ashbyhq.com/outset",
    website: null,
  },
  {
    displayName: "Pear VC",
    sourceType: "ashby" as const,
    atsIdentifier: "pear-vc",
    baseUrl: "https://jobs.ashbyhq.com/pear-vc",
    website: null,
  },
  {
    displayName: "Pergolux",
    sourceType: "ashby" as const,
    atsIdentifier: "pergolux",
    baseUrl: "https://jobs.ashbyhq.com/pergolux",
    website: null,
  },
  {
    displayName: "Perk",
    sourceType: "ashby" as const,
    atsIdentifier: "perk",
    baseUrl: "https://jobs.ashbyhq.com/perk",
    website: null,
  },
  {
    displayName: "Qualitate",
    sourceType: "ashby" as const,
    atsIdentifier: "qualitate",
    baseUrl: "https://jobs.ashbyhq.com/qualitate",
    website: null,
  },
  {
    displayName: "Reducto",
    sourceType: "ashby" as const,
    atsIdentifier: "reducto",
    baseUrl: "https://jobs.ashbyhq.com/reducto",
    website: null,
  },
  {
    displayName: "Replit",
    sourceType: "ashby" as const,
    atsIdentifier: "replit",
    baseUrl: "https://jobs.ashbyhq.com/replit",
    website: null,
  },
  {
    displayName: "Snyk",
    sourceType: "ashby" as const,
    atsIdentifier: "snyk",
    baseUrl: "https://jobs.ashbyhq.com/snyk",
    website: null,
  },
  {
    displayName: "Strava",
    sourceType: "ashby" as const,
    atsIdentifier: "strava",
    baseUrl: "https://jobs.ashbyhq.com/strava",
    website: null,
  },
  {
    displayName: "Talkiatry",
    sourceType: "ashby" as const,
    atsIdentifier: "talkiatry",
    baseUrl: "https://jobs.ashbyhq.com/talkiatry",
    website: null,
  },
  {
    displayName: "Verse Medical",
    sourceType: "ashby" as const,
    atsIdentifier: "versemedical",
    baseUrl: "https://jobs.ashbyhq.com/versemedical",
    website: null,
  },
  {
    displayName: "WireScreen",
    sourceType: "ashby" as const,
    atsIdentifier: "wirescreen",
    baseUrl: "https://jobs.ashbyhq.com/wirescreen",
    website: null,
  },
];

function faviconForWebsite(website: string | null) {
  if (!website) return null;
  try {
    return `https://www.google.com/s2/favicons?domain=${new URL(website).hostname}&sz=128`;
  } catch {
    return null;
  }
}

export async function ensureSeedSourcingBoards(sb: SupabaseClient) {
  const results: Array<{ name: string; action: "inserted" | "updated" | "unchanged"; id: string }> = [];

  for (const board of SOURCING_SEED_BOARDS) {
    const { data: companyRow } = await sb
      .from("companies")
      .select("id,website,logo_url")
      .eq("name", board.displayName)
      .maybeSingle();

    let companyId = companyRow?.id || null;
    if (!companyId) {
      const { data: created } = await sb
        .from("companies")
        .upsert(
          {
            name: board.displayName,
            website: board.website,
            logo_url: faviconForWebsite(board.website),
          },
          { onConflict: "name" },
        )
        .select("id")
        .single();
      companyId = created?.id || null;
    } else {
      const patch: Record<string, unknown> = {};
      if (!companyRow?.website && board.website) patch.website = board.website;
      const logo = faviconForWebsite(board.website);
      if (!companyRow?.logo_url && logo) patch.logo_url = logo;
      if (Object.keys(patch).length > 0) {
        await sb.from("companies").update(patch).eq("id", companyId);
      }
    }

    const normalizedUrl = board.baseUrl.replace(/\/+$/, "");
    const sourceColumns = "id,enabled,validation_state,source_type,ats_identifier,company_id";
    const { data: byToken } = await sb
      .from("sourcing_sources")
      .select(sourceColumns)
      .eq("ats_identifier", board.atsIdentifier)
      .limit(1)
      .maybeSingle();
    const { data: byUrl } = byToken?.id
      ? { data: byToken }
      : await sb.from("sourcing_sources").select(sourceColumns).eq("normalized_url", normalizedUrl).limit(1).maybeSingle();
    const existing = byToken?.id ? byToken : byUrl;

    const payload = {
      display_name: board.displayName,
      base_url: board.baseUrl,
      normalized_url: normalizedUrl,
      source_type: board.sourceType,
      ats_identifier: board.atsIdentifier,
      company_id: companyId,
      validation_state: "allowed",
      validation_confidence: "high",
      enabled: true,
      approval_decision: "approved_as_official_ats",
      approval_notes: "Seeded mid-market ATS board for daily ingest.",
      last_validated_at: new Date().toISOString(),
      approved_at: new Date().toISOString(),
    };

    if (!existing?.id) {
      const { data: inserted, error } = await sb
        .from("sourcing_sources")
        .insert(payload)
        .select("id")
        .single();
      if (error || !inserted?.id) throw new Error(`Unable to insert ${board.displayName}: ${error?.message || "unknown"}`);
      results.push({ name: board.displayName, action: "inserted", id: inserted.id });
      continue;
    }

    const needsUpdate =
      existing.enabled !== true ||
      existing.validation_state !== "allowed" ||
      existing.source_type !== board.sourceType ||
      existing.ats_identifier !== board.atsIdentifier ||
      (!existing.company_id && Boolean(companyId));

    if (needsUpdate) {
      const { error } = await sb.from("sourcing_sources").update(payload).eq("id", existing.id);
      if (error) throw new Error(`Unable to update ${board.displayName}: ${error.message}`);
      results.push({ name: board.displayName, action: "updated", id: existing.id });
    } else {
      results.push({ name: board.displayName, action: "unchanged", id: existing.id });
    }
  }

  return results;
}
