import type { SupabaseClient } from "@supabase/supabase-js";
import { selectSeedSliceWork, SEED_LOOKUP_CHUNK, SEED_WRITES_PER_SLICE, seedBoardUrl, seedWriteAllowed, type StoredSeedSource } from "./pipeline/seedSlice";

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
  {
    displayName: "Benevity",
    sourceType: "ashby" as const,
    atsIdentifier: "benevity",
    baseUrl: "https://jobs.ashbyhq.com/benevity",
    website: null,
  },
  {
    displayName: "BRINC",
    sourceType: "ashby" as const,
    atsIdentifier: "brinc",
    baseUrl: "https://jobs.ashbyhq.com/brinc",
    website: null,
  },
  {
    displayName: "Chainalysis",
    sourceType: "ashby" as const,
    atsIdentifier: "chainalysis-careers",
    baseUrl: "https://jobs.ashbyhq.com/chainalysis-careers",
    website: null,
  },
  {
    displayName: "Chainalysis Government Solutions",
    sourceType: "ashby" as const,
    atsIdentifier: "chainalysis-government-solutions",
    baseUrl: "https://jobs.ashbyhq.com/chainalysis-government-solutions",
    website: null,
  },
  {
    displayName: "Cohere",
    sourceType: "ashby" as const,
    atsIdentifier: "cohere",
    baseUrl: "https://jobs.ashbyhq.com/cohere",
    website: null,
  },
  {
    displayName: "Deepgram",
    sourceType: "ashby" as const,
    atsIdentifier: "Deepgram",
    baseUrl: "https://jobs.ashbyhq.com/Deepgram",
    website: null,
  },
  {
    displayName: "Givebutter",
    sourceType: "ashby" as const,
    atsIdentifier: "givebutter",
    baseUrl: "https://jobs.ashbyhq.com/givebutter",
    website: null,
  },
  {
    displayName: "Grow Therapy",
    sourceType: "ashby" as const,
    atsIdentifier: "grow-therapy",
    baseUrl: "https://jobs.ashbyhq.com/grow-therapy",
    website: null,
  },
  {
    displayName: "Harmony",
    sourceType: "ashby" as const,
    atsIdentifier: "harmony",
    baseUrl: "https://jobs.ashbyhq.com/harmony",
    website: null,
  },
  {
    displayName: "Iterable",
    sourceType: "ashby" as const,
    atsIdentifier: "iterable",
    baseUrl: "https://jobs.ashbyhq.com/iterable",
    website: null,
  },
  {
    displayName: "Jerry.ai",
    sourceType: "ashby" as const,
    atsIdentifier: "jerry.ai",
    baseUrl: "https://jobs.ashbyhq.com/jerry.ai",
    website: null,
  },
  {
    displayName: "Lean Layer",
    sourceType: "ashby" as const,
    atsIdentifier: "LeanLayer",
    baseUrl: "https://jobs.ashbyhq.com/LeanLayer",
    website: null,
  },
  {
    displayName: "LiveKit",
    sourceType: "ashby" as const,
    atsIdentifier: "livekit",
    baseUrl: "https://jobs.ashbyhq.com/livekit",
    website: null,
  },
  {
    displayName: "Manychat",
    sourceType: "ashby" as const,
    atsIdentifier: "manychat",
    baseUrl: "https://jobs.ashbyhq.com/manychat",
    website: null,
  },
  {
    displayName: "Marble Health",
    sourceType: "ashby" as const,
    atsIdentifier: "marblehealth",
    baseUrl: "https://jobs.ashbyhq.com/marblehealth",
    website: null,
  },
  {
    displayName: "MMA Global",
    sourceType: "ashby" as const,
    atsIdentifier: "mma-global",
    baseUrl: "https://jobs.ashbyhq.com/mma-global",
    website: null,
  },
  {
    displayName: "monday.com",
    sourceType: "ashby" as const,
    atsIdentifier: "monday.com",
    baseUrl: "https://jobs.ashbyhq.com/monday.com",
    website: null,
  },
  {
    displayName: "Nooks",
    sourceType: "ashby" as const,
    atsIdentifier: "nooks",
    baseUrl: "https://jobs.ashbyhq.com/nooks",
    website: null,
  },
  {
    displayName: "OnePay",
    sourceType: "ashby" as const,
    atsIdentifier: "oneapp",
    baseUrl: "https://jobs.ashbyhq.com/oneapp",
    website: null,
  },
  {
    displayName: "Persona",
    sourceType: "ashby" as const,
    atsIdentifier: "Persona",
    baseUrl: "https://jobs.ashbyhq.com/Persona",
    website: null,
  },
  {
    displayName: "Playlab",
    sourceType: "ashby" as const,
    atsIdentifier: "Playlab",
    baseUrl: "https://jobs.ashbyhq.com/Playlab",
    website: null,
  },
  {
    displayName: "Rebuy",
    sourceType: "ashby" as const,
    atsIdentifier: "rebuy",
    baseUrl: "https://jobs.ashbyhq.com/rebuy",
    website: null,
  },
  {
    displayName: "Rula",
    sourceType: "ashby" as const,
    atsIdentifier: "rula",
    baseUrl: "https://jobs.ashbyhq.com/rula",
    website: null,
  },
  {
    displayName: "Second Front Systems",
    sourceType: "ashby" as const,
    atsIdentifier: "Second-Front-Systems",
    baseUrl: "https://jobs.ashbyhq.com/Second-Front-Systems",
    website: null,
  },
  {
    displayName: "Solink",
    sourceType: "ashby" as const,
    atsIdentifier: "Solink",
    baseUrl: "https://jobs.ashbyhq.com/Solink",
    website: null,
  },
  {
    displayName: "Spellbook",
    sourceType: "ashby" as const,
    atsIdentifier: "spellbook.com",
    baseUrl: "https://jobs.ashbyhq.com/spellbook.com",
    website: null,
  },
  {
    displayName: "Teamworks",
    sourceType: "ashby" as const,
    atsIdentifier: "teamworks",
    baseUrl: "https://jobs.ashbyhq.com/teamworks",
    website: null,
  },
  {
    displayName: "Temporal",
    sourceType: "ashby" as const,
    atsIdentifier: "temporal",
    baseUrl: "https://jobs.ashbyhq.com/temporal",
    website: null,
  },
  {
    displayName: "Trustly",
    sourceType: "ashby" as const,
    atsIdentifier: "trustly",
    baseUrl: "https://jobs.ashbyhq.com/trustly",
    website: null,
  },
  {
    displayName: "vCluster Labs",
    sourceType: "ashby" as const,
    atsIdentifier: "vclusterlabs",
    baseUrl: "https://jobs.ashbyhq.com/vclusterlabs",
    website: null,
  },
  {
    displayName: "Clover Health",
    sourceType: "greenhouse" as const,
    atsIdentifier: "cloverhealth",
    baseUrl: "https://boards.greenhouse.io/cloverhealth",
    website: null,
  },
  {
    displayName: "Coinbase",
    sourceType: "greenhouse" as const,
    atsIdentifier: "coinbase",
    baseUrl: "https://boards.greenhouse.io/coinbase",
    website: null,
  },
  {
    displayName: "Crunchyroll",
    sourceType: "greenhouse" as const,
    atsIdentifier: "crunchyroll",
    baseUrl: "https://boards.greenhouse.io/crunchyroll",
    website: null,
  },
  {
    displayName: "Microsoft",
    sourceType: "greenhouse" as const,
    atsIdentifier: "microsoftcorporation",
    baseUrl: "https://boards.greenhouse.io/microsoftcorporation",
    website: null,
  },
  {
    displayName: "Mixpanel",
    sourceType: "greenhouse" as const,
    atsIdentifier: "mixpanel",
    baseUrl: "https://boards.greenhouse.io/mixpanel",
    website: null,
  },
  {
    displayName: "Motive",
    sourceType: "greenhouse" as const,
    atsIdentifier: "gomotive",
    baseUrl: "https://boards.greenhouse.io/gomotive",
    website: null,
  },
  {
    displayName: "Nice",
    sourceType: "greenhouse" as const,
    atsIdentifier: "nice",
    baseUrl: "https://boards.eu.greenhouse.io/nice",
    website: null,
  },
  {
    displayName: "PerfectServe",
    sourceType: "greenhouse" as const,
    atsIdentifier: "perfectserve",
    baseUrl: "https://boards.greenhouse.io/perfectserve",
    website: null,
  },
  {
    displayName: "Pindrop",
    sourceType: "greenhouse" as const,
    atsIdentifier: "pindropsecurity",
    baseUrl: "https://boards.greenhouse.io/pindropsecurity",
    website: null,
  },
  {
    displayName: "Verkada",
    sourceType: "greenhouse" as const,
    atsIdentifier: "verkada",
    baseUrl: "https://boards.greenhouse.io/verkada",
    website: null,
  },
  {
    displayName: "Aledade",
    sourceType: "lever" as const,
    atsIdentifier: "aledade",
    baseUrl: "https://jobs.lever.co/aledade",
    website: null,
  },
  {
    displayName: "Arcadia",
    sourceType: "lever" as const,
    atsIdentifier: "arcadia",
    baseUrl: "https://jobs.lever.co/arcadia",
    website: null,
  },
  {
    displayName: "Copia Automation",
    sourceType: "lever" as const,
    atsIdentifier: "copia",
    baseUrl: "https://jobs.lever.co/copia",
    website: null,
  },
  {
    displayName: "GHJ",
    sourceType: "lever" as const,
    atsIdentifier: "ghj",
    baseUrl: "https://jobs.lever.co/ghj",
    website: null,
  },
  {
    displayName: "Ketch",
    sourceType: "lever" as const,
    atsIdentifier: "Ketch",
    baseUrl: "https://jobs.lever.co/Ketch",
    website: null,
  },
  {
    displayName: "Laminar",
    sourceType: "lever" as const,
    atsIdentifier: "runlaminar",
    baseUrl: "https://jobs.lever.co/runlaminar",
    website: null,
  },
  {
    displayName: "Lone Wolf",
    sourceType: "lever" as const,
    atsIdentifier: "lwolf",
    baseUrl: "https://jobs.lever.co/lwolf",
    website: null,
  },
  {
    displayName: "Magnify",
    sourceType: "lever" as const,
    atsIdentifier: "magnify",
    baseUrl: "https://jobs.lever.co/magnify",
    website: null,
  },
  {
    displayName: "MoonPay",
    sourceType: "lever" as const,
    atsIdentifier: "moonpay",
    baseUrl: "https://jobs.lever.co/moonpay",
    website: null,
  },
  {
    displayName: "Panopto",
    sourceType: "lever" as const,
    atsIdentifier: "panopto",
    baseUrl: "https://jobs.lever.co/panopto",
    website: null,
  },
  {
    displayName: "People.ai",
    sourceType: "lever" as const,
    atsIdentifier: "people-ai",
    baseUrl: "https://jobs.lever.co/people-ai",
    website: null,
  },
  {
    displayName: "PointClickCare",
    sourceType: "lever" as const,
    atsIdentifier: "pointclickcare",
    baseUrl: "https://jobs.lever.co/pointclickcare",
    website: null,
  },
  {
    displayName: "Restaurant365",
    sourceType: "lever" as const,
    atsIdentifier: "restaurant365",
    baseUrl: "https://jobs.lever.co/restaurant365",
    website: null,
  },
  {
    displayName: "Wing",
    sourceType: "lever" as const,
    atsIdentifier: "getwingapp",
    baseUrl: "https://jobs.lever.co/getwingapp",
    website: null,
  },
  {
    displayName: "AbbVie",
    sourceType: "smartrecruiters" as const,
    atsIdentifier: "abbvie",
    baseUrl: "https://jobs.smartrecruiters.com/abbvie",
    website: null,
  },
  {
    displayName: "Assent",
    sourceType: "smartrecruiters" as const,
    atsIdentifier: "assent",
    baseUrl: "https://jobs.smartrecruiters.com/assent",
    website: null,
  },
  {
    displayName: "Care.com",
    sourceType: "smartrecruiters" as const,
    atsIdentifier: "carecom1",
    baseUrl: "https://jobs.smartrecruiters.com/carecom1",
    website: null,
  },
  {
    displayName: "Freshworks",
    sourceType: "smartrecruiters" as const,
    atsIdentifier: "freshworks",
    baseUrl: "https://jobs.smartrecruiters.com/freshworks",
    website: null,
  },
  {
    displayName: "NBCUniversal",
    sourceType: "smartrecruiters" as const,
    atsIdentifier: "nbcuniversal3",
    baseUrl: "https://jobs.smartrecruiters.com/nbcuniversal3",
    website: null,
  },
  {
    displayName: "Nexthink",
    sourceType: "smartrecruiters" as const,
    atsIdentifier: "nexthink",
    baseUrl: "https://jobs.smartrecruiters.com/nexthink",
    website: null,
  },
  {
    displayName: "QAD",
    sourceType: "smartrecruiters" as const,
    atsIdentifier: "qadinc",
    baseUrl: "https://jobs.smartrecruiters.com/qadinc",
    website: null,
  },
  {
    displayName: "Sectigo",
    sourceType: "smartrecruiters" as const,
    atsIdentifier: "sectigo",
    baseUrl: "https://jobs.smartrecruiters.com/sectigo",
    website: null,
  },
  {
    displayName: "Wise",
    sourceType: "smartrecruiters" as const,
    atsIdentifier: "wise",
    baseUrl: "https://jobs.smartrecruiters.com/wise",
    website: null,
  },
  {
    displayName: "Xplor",
    sourceType: "smartrecruiters" as const,
    atsIdentifier: "xplor",
    baseUrl: "https://jobs.smartrecruiters.com/xplor",
    website: null,
  },
  {
    displayName: "Raydar",
    sourceType: "workable" as const,
    atsIdentifier: "raydar",
    baseUrl: "https://apply.workable.com/raydar",
    website: null,
  },
  {
    displayName: "Secure IQ Services",
    sourceType: "workable" as const,
    atsIdentifier: "secure-iq-services",
    baseUrl: "https://apply.workable.com/secure-iq-services",
    website: null,
  },
  {
    displayName: "Clipboard",
    sourceType: "ashby" as const,
    atsIdentifier: "clipboard",
    baseUrl: "https://jobs.ashbyhq.com/clipboard",
    website: null,
  },
  {
    displayName: "Ellipsis Health",
    sourceType: "ashby" as const,
    atsIdentifier: "ellipsis-health",
    baseUrl: "https://jobs.ashbyhq.com/ellipsis-health",
    website: null,
  },
  {
    displayName: "January",
    sourceType: "ashby" as const,
    atsIdentifier: "january",
    baseUrl: "https://jobs.ashbyhq.com/january",
    website: null,
  },
  {
    displayName: "Rowan Digital Infrastructure",
    sourceType: "ashby" as const,
    atsIdentifier: "rowan",
    baseUrl: "https://jobs.ashbyhq.com/rowan",
    website: null,
  },
  {
    displayName: "Tremendous",
    sourceType: "ashby" as const,
    atsIdentifier: "tremendous",
    baseUrl: "https://jobs.ashbyhq.com/tremendous",
    website: null,
  },
  {
    displayName: "commercetools",
    sourceType: "greenhouse" as const,
    atsIdentifier: "commercetools",
    baseUrl: "https://boards.greenhouse.io/commercetools",
    website: null,
  },
  {
    displayName: "OpenTable",
    sourceType: "greenhouse" as const,
    atsIdentifier: "opentable",
    baseUrl: "https://boards.greenhouse.io/opentable",
    website: null,
  },
  {
    displayName: "Sword Health",
    sourceType: "greenhouse" as const,
    atsIdentifier: "swordhealth",
    baseUrl: "https://boards.greenhouse.io/swordhealth",
    website: null,
  },
  {
    displayName: "Torch Dental",
    sourceType: "lever" as const,
    atsIdentifier: "torchdental",
    baseUrl: "https://jobs.lever.co/torchdental",
    website: null,
  },
  {
    displayName: "AIR Communities",
    sourceType: "smartrecruiters" as const,
    atsIdentifier: "aircommunities",
    baseUrl: "https://jobs.smartrecruiters.com/aircommunities",
    website: null,
  },
  {
    displayName: "Klick",
    sourceType: "smartrecruiters" as const,
    atsIdentifier: "klick1",
    baseUrl: "https://jobs.smartrecruiters.com/klick1",
    website: null,
  },
  {
    displayName: "Reusables.com",
    sourceType: "workable" as const,
    atsIdentifier: "reusables-dot-c-om",
    baseUrl: "https://apply.workable.com/reusables-dot-c-om",
    website: null,
  },
  {
    displayName: "Arceus",
    sourceType: "ashby" as const,
    atsIdentifier: "arceus",
    baseUrl: "https://jobs.ashbyhq.com/arceus",
    website: null,
  },
  {
    displayName: "Baseten",
    sourceType: "ashby" as const,
    atsIdentifier: "baseten",
    baseUrl: "https://jobs.ashbyhq.com/baseten",
    website: null,
  },
  {
    displayName: "Dandy",
    sourceType: "ashby" as const,
    atsIdentifier: "dandy",
    baseUrl: "https://jobs.ashbyhq.com/dandy",
    website: null,
  },
  {
    displayName: "Equip Health",
    sourceType: "ashby" as const,
    atsIdentifier: "equip",
    baseUrl: "https://jobs.ashbyhq.com/equip",
    website: null,
  },
  {
    displayName: "Flagler Health",
    sourceType: "ashby" as const,
    atsIdentifier: "flaglerhealth",
    baseUrl: "https://jobs.ashbyhq.com/flaglerhealth",
    website: null,
  },
  {
    displayName: "Imprint",
    sourceType: "ashby" as const,
    atsIdentifier: "imprint",
    baseUrl: "https://jobs.ashbyhq.com/imprint",
    website: null,
  },
  {
    displayName: "Ironclad",
    sourceType: "ashby" as const,
    atsIdentifier: "ironcladhq",
    baseUrl: "https://jobs.ashbyhq.com/ironcladhq",
    website: null,
  },
  {
    displayName: "Kin Insurance",
    sourceType: "ashby" as const,
    atsIdentifier: "kin",
    baseUrl: "https://jobs.ashbyhq.com/kin",
    website: null,
  },
  {
    displayName: "Nectar",
    sourceType: "ashby" as const,
    atsIdentifier: "nectar",
    baseUrl: "https://jobs.ashbyhq.com/nectar",
    website: null,
  },
  {
    displayName: "Passage Health",
    sourceType: "ashby" as const,
    atsIdentifier: "passagehealth",
    baseUrl: "https://jobs.ashbyhq.com/passagehealth",
    website: null,
  },
  {
    displayName: "Phasic Energy Co",
    sourceType: "ashby" as const,
    atsIdentifier: "phasic",
    baseUrl: "https://jobs.ashbyhq.com/phasic",
    website: null,
  },
  {
    displayName: "PHIL",
    sourceType: "ashby" as const,
    atsIdentifier: "phil",
    baseUrl: "https://jobs.ashbyhq.com/phil",
    website: null,
  },
  {
    displayName: "Plaid",
    sourceType: "ashby" as const,
    atsIdentifier: "plaid",
    baseUrl: "https://jobs.ashbyhq.com/plaid",
    website: null,
  },
  {
    displayName: "Rillet",
    sourceType: "ashby" as const,
    atsIdentifier: "rillet",
    baseUrl: "https://jobs.ashbyhq.com/rillet",
    website: null,
  },
  {
    displayName: "Sophos",
    sourceType: "ashby" as const,
    atsIdentifier: "sophos",
    baseUrl: "https://jobs.ashbyhq.com/sophos",
    website: null,
  },
  {
    displayName: "BridgeBio",
    sourceType: "greenhouse" as const,
    atsIdentifier: "bridgebio",
    baseUrl: "https://boards.greenhouse.io/bridgebio",
    website: null,
  },
  {
    displayName: "Chainguard",
    sourceType: "greenhouse" as const,
    atsIdentifier: "chainguard",
    baseUrl: "https://boards.greenhouse.io/chainguard",
    website: null,
  },
  {
    displayName: "Pure Storage",
    sourceType: "greenhouse" as const,
    atsIdentifier: "purestorage",
    baseUrl: "https://boards.greenhouse.io/purestorage",
    website: null,
  },
  {
    displayName: "StubHub",
    sourceType: "greenhouse" as const,
    atsIdentifier: "stubhubinc",
    baseUrl: "https://boards.greenhouse.io/stubhubinc",
    website: null,
  },
  {
    displayName: "CourtAvenue",
    sourceType: "lever" as const,
    atsIdentifier: "court-avenue",
    baseUrl: "https://jobs.lever.co/court-avenue",
    website: null,
  },
  {
    displayName: "Hunt ST",
    sourceType: "workable" as const,
    atsIdentifier: "hunt-st",
    baseUrl: "https://apply.workable.com/hunt-st",
    website: null,
  },
  {
    displayName: "Marathon Talent",
    sourceType: "workable" as const,
    atsIdentifier: "marathon-talent",
    baseUrl: "https://apply.workable.com/marathon-talent",
    website: null,
  },
  {
    displayName: "Atlas Privacy",
    sourceType: "ashby" as const,
    atsIdentifier: "atlas-privacy",
    baseUrl: "https://jobs.ashbyhq.com/atlas-privacy",
    website: null,
  },
  {
    displayName: "Joinsherpa",
    sourceType: "ashby" as const,
    atsIdentifier: "joinsherpa",
    baseUrl: "https://jobs.ashbyhq.com/joinsherpa",
    website: null,
  },
  {
    displayName: "Lambda",
    sourceType: "ashby" as const,
    atsIdentifier: "lambda",
    baseUrl: "https://jobs.ashbyhq.com/lambda",
    website: null,
  },
  {
    displayName: "Leap",
    sourceType: "ashby" as const,
    atsIdentifier: "leap",
    baseUrl: "https://jobs.ashbyhq.com/leap",
    website: null,
  },
  {
    displayName: "Veho Tech Inc",
    sourceType: "ashby" as const,
    atsIdentifier: "veho-tech-inc",
    baseUrl: "https://jobs.ashbyhq.com/veho-tech-inc",
    website: null,
  },
  {
    displayName: "Eve",
    sourceType: "greenhouse" as const,
    atsIdentifier: "eve",
    baseUrl: "https://boards.greenhouse.io/eve",
    website: null,
  },
  {
    displayName: "Tubi",
    sourceType: "greenhouse" as const,
    atsIdentifier: "tubitv",
    baseUrl: "https://boards.greenhouse.io/tubitv",
    website: null,
  },
  {
    displayName: "Glimp Se",
    sourceType: "ashby" as const,
    atsIdentifier: "glimp-se",
    baseUrl: "https://jobs.ashbyhq.com/glimp-se",
    website: null,
  },
  {
    displayName: "10Xteam",
    sourceType: "ashby" as const,
    atsIdentifier: "10xteam",
    baseUrl: "https://jobs.ashbyhq.com/10xteam",
    website: null,
  },
  {
    displayName: "Atomic Financial",
    sourceType: "ashby" as const,
    atsIdentifier: "atomic-financial",
    baseUrl: "https://jobs.ashbyhq.com/atomic-financial",
    website: null,
  },
  {
    displayName: "Basis Research",
    sourceType: "ashby" as const,
    atsIdentifier: "basis-research",
    baseUrl: "https://jobs.ashbyhq.com/basis-research",
    website: null,
  },
  {
    displayName: "Careerswift.Ai",
    sourceType: "ashby" as const,
    atsIdentifier: "careerswift.ai",
    baseUrl: "https://jobs.ashbyhq.com/careerswift.ai",
    website: null,
  },
  {
    displayName: "Cloudscaler",
    sourceType: "ashby" as const,
    atsIdentifier: "cloudscaler",
    baseUrl: "https://jobs.ashbyhq.com/cloudscaler",
    website: null,
  },
  {
    displayName: "Conduit Health",
    sourceType: "ashby" as const,
    atsIdentifier: "conduit-health",
    baseUrl: "https://jobs.ashbyhq.com/conduit-health",
    website: null,
  },
  {
    displayName: "Ddn",
    sourceType: "ashby" as const,
    atsIdentifier: "ddn",
    baseUrl: "https://jobs.ashbyhq.com/ddn",
    website: null,
  },
  {
    displayName: "Joko",
    sourceType: "ashby" as const,
    atsIdentifier: "joko",
    baseUrl: "https://jobs.ashbyhq.com/joko",
    website: null,
  },
  {
    displayName: "Mecka.Ai",
    sourceType: "ashby" as const,
    atsIdentifier: "mecka.ai",
    baseUrl: "https://jobs.ashbyhq.com/mecka.ai",
    website: null,
  },
  {
    displayName: "Morpho",
    sourceType: "ashby" as const,
    atsIdentifier: "morpho",
    baseUrl: "https://jobs.ashbyhq.com/morpho",
    website: null,
  },
  {
    displayName: "Niantic Spatial",
    sourceType: "ashby" as const,
    atsIdentifier: "niantic-spatial",
    baseUrl: "https://jobs.ashbyhq.com/niantic-spatial",
    website: null,
  },
  {
    displayName: "Ontra",
    sourceType: "ashby" as const,
    atsIdentifier: "ontra",
    baseUrl: "https://jobs.ashbyhq.com/ontra",
    website: null,
  },
  {
    displayName: "Openai Deployment Company",
    sourceType: "ashby" as const,
    atsIdentifier: "openai-deployment-company",
    baseUrl: "https://jobs.ashbyhq.com/openai-deployment-company",
    website: null,
  },
  {
    displayName: "Openai Foundation",
    sourceType: "ashby" as const,
    atsIdentifier: "openai-foundation",
    baseUrl: "https://jobs.ashbyhq.com/openai-foundation",
    website: null,
  },
  {
    displayName: "Optro",
    sourceType: "ashby" as const,
    atsIdentifier: "optro",
    baseUrl: "https://jobs.ashbyhq.com/optro",
    website: null,
  },
  {
    displayName: "Outersignal",
    sourceType: "ashby" as const,
    atsIdentifier: "outersignal",
    baseUrl: "https://jobs.ashbyhq.com/outersignal",
    website: null,
  },
  {
    displayName: "Shiftsmart",
    sourceType: "ashby" as const,
    atsIdentifier: "shiftsmart",
    baseUrl: "https://jobs.ashbyhq.com/shiftsmart",
    website: null,
  },
  {
    displayName: "Signalfire",
    sourceType: "ashby" as const,
    atsIdentifier: "SignalFire",
    baseUrl: "https://jobs.ashbyhq.com/SignalFire",
    website: null,
  },
  {
    displayName: "Taxwire",
    sourceType: "ashby" as const,
    atsIdentifier: "taxwire",
    baseUrl: "https://jobs.ashbyhq.com/taxwire",
    website: null,
  },
  {
    displayName: "Twelve Labs",
    sourceType: "ashby" as const,
    atsIdentifier: "twelve-labs",
    baseUrl: "https://jobs.ashbyhq.com/twelve-labs",
    website: null,
  },
  {
    displayName: "Volta",
    sourceType: "ashby" as const,
    atsIdentifier: "volta",
    baseUrl: "https://jobs.ashbyhq.com/volta",
    website: null,
  },
  {
    displayName: "Wagmo",
    sourceType: "ashby" as const,
    atsIdentifier: "wagmo",
    baseUrl: "https://jobs.ashbyhq.com/wagmo",
    website: null,
  },
  {
    displayName: "Alphasense",
    sourceType: "greenhouse" as const,
    atsIdentifier: "alphasense",
    baseUrl: "https://boards.greenhouse.io/alphasense",
    website: null,
  },
  {
    displayName: "Blueprint Technologies",
    sourceType: "greenhouse" as const,
    atsIdentifier: "bpcs",
    baseUrl: "https://boards.greenhouse.io/bpcs",
    website: null,
  },
  {
    displayName: "Grvty",
    sourceType: "greenhouse" as const,
    atsIdentifier: "grvty",
    baseUrl: "https://boards.greenhouse.io/grvty",
    website: null,
  },
  {
    displayName: "Loft Federal",
    sourceType: "greenhouse" as const,
    atsIdentifier: "loftfederal",
    baseUrl: "https://boards.greenhouse.io/loftfederal",
    website: null,
  },
  {
    displayName: "Rubrik",
    sourceType: "greenhouse" as const,
    atsIdentifier: "rubrik",
    baseUrl: "https://boards.greenhouse.io/rubrik",
    website: null,
  },
  {
    displayName: "Spark Advisors",
    sourceType: "greenhouse" as const,
    atsIdentifier: "sparkadvisors",
    baseUrl: "https://boards.greenhouse.io/sparkadvisors",
    website: null,
  },
  {
    displayName: "Triplelift",
    sourceType: "greenhouse" as const,
    atsIdentifier: "triplelift",
    baseUrl: "https://boards.greenhouse.io/triplelift",
    website: null,
  },
  {
    displayName: "Voyager Technologies, Inc.",
    sourceType: "greenhouse" as const,
    atsIdentifier: "voyagertechnologiesinc",
    baseUrl: "https://boards.greenhouse.io/voyagertechnologiesinc",
    website: null,
  },
  {
    displayName: "Halton Healthcare",
    sourceType: "smartrecruiters" as const,
    atsIdentifier: "haltonhealthcare1",
    baseUrl: "https://jobs.smartrecruiters.com/haltonhealthcare1",
    website: null,
  },
  {
    displayName: "Adverity",
    sourceType: "workable" as const,
    atsIdentifier: "adverity",
    baseUrl: "https://apply.workable.com/adverity",
    website: null,
  },
  {
    displayName: "Limitless Agency",
    sourceType: "workable" as const,
    atsIdentifier: "limitless-agency",
    baseUrl: "https://apply.workable.com/limitless-agency",
    website: null,
  },
  {
    displayName: "Quantify Specialty Care",
    sourceType: "workable" as const,
    atsIdentifier: "quantify-specialty-care",
    baseUrl: "https://apply.workable.com/quantify-specialty-care",
    website: null,
  },
  {
    displayName: "Mursion Inc",
    sourceType: "workable" as const,
    atsIdentifier: "mursion-inc",
    baseUrl: "https://apply.workable.com/mursion-inc",
    website: null,
  },
  {
    displayName: "UtiliSave LLC",
    sourceType: "workable" as const,
    atsIdentifier: "utilisave-llc-1",
    baseUrl: "https://apply.workable.com/utilisave-llc-1",
    website: null,
  },
  {
    displayName: "Panorama Education",
    sourceType: "workable" as const,
    atsIdentifier: "panorama-education",
    baseUrl: "https://apply.workable.com/panorama-education",
    website: null,
  },
  {
    displayName: "TJM Labs",
    sourceType: "workable" as const,
    atsIdentifier: "tjm-labs-1",
    baseUrl: "https://apply.workable.com/tjm-labs-1",
    website: null,
  },
  {
    displayName: "Evolv Technologies Inc.",
    sourceType: "workable" as const,
    atsIdentifier: "evolv-technology",
    baseUrl: "https://apply.workable.com/evolv-technology",
    website: null,
  },
  {
    displayName: "AI Acquisition",
    sourceType: "workable" as const,
    atsIdentifier: "ai-acquisition",
    baseUrl: "https://apply.workable.com/ai-acquisition",
    website: null,
  },
  {
    displayName: "Client Accelerators",
    sourceType: "workable" as const,
    atsIdentifier: "client-accelerators",
    baseUrl: "https://apply.workable.com/client-accelerators",
    website: null,
  },
  {
    displayName: "Mindex",
    sourceType: "workable" as const,
    atsIdentifier: "mindex",
    baseUrl: "https://apply.workable.com/mindex",
    website: null,
  },
  {
    displayName: "BMAT Music Innovators",
    sourceType: "workable" as const,
    atsIdentifier: "bmat",
    baseUrl: "https://apply.workable.com/bmat",
    website: null,
  },
  {
    displayName: "Kooth",
    sourceType: "workable" as const,
    atsIdentifier: "koothjobs",
    baseUrl: "https://apply.workable.com/koothjobs",
    website: null,
  },
  {
    displayName: "Move For Hunger",
    sourceType: "workable" as const,
    atsIdentifier: "move-for-hunger",
    baseUrl: "https://apply.workable.com/move-for-hunger",
    website: null,
  },
  {
    displayName: "Plum Inc",
    sourceType: "workable" as const,
    atsIdentifier: "plum-inc",
    baseUrl: "https://apply.workable.com/plum-inc",
    website: null,
  },
  {
    displayName: "Albireo Energy",
    sourceType: "workable" as const,
    atsIdentifier: "albireo-energy",
    baseUrl: "https://apply.workable.com/albireo-energy",
    website: null,
  },
  {
    displayName: "Quadient",
    sourceType: "smartrecruiters" as const,
    atsIdentifier: "quadient1",
    baseUrl: "https://jobs.smartrecruiters.com/quadient1",
    website: null,
  },
  {
    displayName: "PAR Technology",
    sourceType: "ashby" as const,
    atsIdentifier: "par technology",
    baseUrl: "https://jobs.ashbyhq.com/par%20technology",
    website: null,
  },
  {
    displayName: "Blackpoint Cyber",
    sourceType: "ashby" as const,
    atsIdentifier: "blackpoint cyber",
    baseUrl: "https://jobs.ashbyhq.com/blackpoint%20cyber",
    website: null,
  },
  {
    displayName: "SnapMagic",
    sourceType: "ashby" as const,
    atsIdentifier: "snapmagic",
    baseUrl: "https://jobs.ashbyhq.com/snapmagic",
    website: null,
  },
  {
    displayName: "Zip Security",
    sourceType: "ashby" as const,
    atsIdentifier: "zip security",
    baseUrl: "https://jobs.ashbyhq.com/zip%20security",
    website: null,
  },
  {
    displayName: "Superhuman",
    sourceType: "ashby" as const,
    atsIdentifier: "superhuman platform inc",
    baseUrl: "https://jobs.ashbyhq.com/superhuman%20platform%20inc",
    website: null,
  },
  {
    displayName: "Runpod",
    sourceType: "ashby" as const,
    atsIdentifier: "runpod",
    baseUrl: "https://jobs.ashbyhq.com/runpod",
    website: null,
  },
  {
    displayName: "WithMe, Inc.",
    sourceType: "greenhouse" as const,
    atsIdentifier: "withmeinc",
    baseUrl: "https://boards.greenhouse.io/withmeinc",
    website: null,
  },
  {
    displayName: "Moka.Care",
    sourceType: "lever" as const,
    atsIdentifier: "moka.care",
    baseUrl: "https://jobs.lever.co/moka.care",
    website: null,
  },
  {
    displayName: "Axon",
    sourceType: "greenhouse" as const,
    atsIdentifier: "axon",
    baseUrl: "https://boards.greenhouse.io/axon",
    website: null,
  },
  {
    displayName: "Kenn",
    sourceType: "greenhouse" as const,
    atsIdentifier: "kenn",
    baseUrl: "https://boards.greenhouse.io/kenn",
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

type SeedWrite = { name: string; action: "inserted" | "updated" | "unchanged"; id: string };

async function ensureOneSeedBoard(sb: SupabaseClient, board: (typeof SOURCING_SEED_BOARDS)[number]): Promise<SeedWrite> {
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

  const normalizedUrl = seedBoardUrl(board.baseUrl);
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
    return { name: board.displayName, action: "inserted", id: inserted.id };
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
    return { name: board.displayName, action: "updated", id: existing.id };
  }

  return { name: board.displayName, action: "unchanged", id: existing.id };
}

/** Offline full sync used by scripts. The nightly slice uses ensureSeedSlice instead. */
export async function ensureSeedSourcingBoards(sb: SupabaseClient) {
  const results: SeedWrite[] = [];
  for (const board of SOURCING_SEED_BOARDS) {
    results.push(await ensureOneSeedBoard(sb, board));
  }
  return results;
}

type SourceLookupRow = {
  id: string;
  enabled: boolean | null;
  validation_state: string | null;
  source_type: string | null;
  ats_identifier: string | null;
  company_id: string | null;
  normalized_url: string | null;
};

function toStoredSeedSource(row: SourceLookupRow): StoredSeedSource {
  return {
    atsIdentifier: row.ats_identifier,
    normalizedUrl: row.normalized_url,
    enabled: row.enabled === true,
    validationState: row.validation_state || "",
    sourceType: row.source_type || "",
    companyId: row.company_id,
  };
}

type SeedBoard = (typeof SOURCING_SEED_BOARDS)[number];

async function loadStoredSeedSources(sb: SupabaseClient, boards: readonly SeedBoard[]) {
  const columns = "id,enabled,validation_state,source_type,ats_identifier,company_id,normalized_url";
  const byId = new Map<string, StoredSeedSource>();
  let lookups = 0;
  const identifiers = [...new Set(boards.map((board) => board.atsIdentifier))];
  for (let index = 0; index < identifiers.length; index += SEED_LOOKUP_CHUNK) {
    const chunk = identifiers.slice(index, index + SEED_LOOKUP_CHUNK);
    lookups += 1;
    const { data, error } = await sb.from("sourcing_sources").select(columns).in("ats_identifier", chunk);
    if (error) throw new Error(`Unable to load seed sources: ${error.message}`);
    for (const row of (data || []) as SourceLookupRow[]) byId.set(row.id, toStoredSeedSource(row));
  }
  const matched = new Set([...byId.values()].map((row) => row.atsIdentifier).filter((value): value is string => Boolean(value)));
  const urls = [...new Set(boards.filter((board) => !matched.has(board.atsIdentifier)).map((board) => seedBoardUrl(board.baseUrl)))];
  for (let index = 0; index < urls.length; index += SEED_LOOKUP_CHUNK) {
    const chunk = urls.slice(index, index + SEED_LOOKUP_CHUNK);
    lookups += 1;
    const { data, error } = await sb.from("sourcing_sources").select(columns).in("normalized_url", chunk);
    if (error) throw new Error(`Unable to load seed sources: ${error.message}`);
    for (const row of (data || []) as SourceLookupRow[]) {
      if (!byId.has(row.id)) byId.set(row.id, toStoredSeedSource(row));
    }
  }
  return { stored: [...byId.values()], lookups };
}

/**
 * Nightly slice seed step. A few bulk reads decide which boards are missing.
 * At most SEED_WRITES_PER_SLICE of those are written. The rest stay in `remaining`
 * for the next slice. Boards already enabled are left for the refresh queue.
 */
export async function ensureSeedSlice(
  sb: SupabaseClient,
  args?: { limit?: number; deadline?: number | null; boards?: readonly SeedBoard[] },
) {
  const boards = args?.boards || SOURCING_SEED_BOARDS;
  const { stored, lookups } = await loadStoredSeedSources(sb, boards);
  const selected = selectSeedSliceWork(boards, stored, args?.limit ?? SEED_WRITES_PER_SLICE);
  if (!seedWriteAllowed(args?.deadline)) {
    return { inserted: 0, updated: 0, remaining: selected.work.length + selected.remaining, lookups };
  }
  let inserted = 0;
  let updated = 0;
  let written = 0;
  for (const board of selected.work) {
    if (!seedWriteAllowed(args?.deadline)) break;
    const result = await ensureOneSeedBoard(sb, board);
    written += 1;
    if (result.action === "inserted") inserted += 1;
    else if (result.action === "updated") updated += 1;
  }
  return {
    inserted,
    updated,
    remaining: selected.remaining + (selected.work.length - written),
    lookups,
  };
}
