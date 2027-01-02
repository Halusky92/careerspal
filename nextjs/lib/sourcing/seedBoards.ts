import type { SupabaseClient } from "@supabase/supabase-js";
import { atsIdentifierAllowsCaseInsensitiveMatch, escapeIlikeExact, pickExistingSourceRow } from "./atsIdentifierCase";
import { lookupExistingSourcingSource } from "./sourceLookup";
import { selectSeedSliceWork, SEED_LOOKUP_CHUNK, SEED_WRITES_PER_SLICE, seedBoardUrl, seedWriteAllowed, sourceRunConfirmsDeadAts, type StoredSeedSource } from "./pipeline/seedSlice";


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
    displayName: "Augur",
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
  {
    displayName: "Ceribell",
    sourceType: "greenhouse" as const,
    atsIdentifier: "ceribell",
    baseUrl: "https://boards.greenhouse.io/ceribell",
    website: null,
  },
  {
    displayName: "Commvault",
    sourceType: "greenhouse" as const,
    atsIdentifier: "commvault",
    baseUrl: "https://boards.greenhouse.io/commvault",
    website: null,
  },
  {
    displayName: "Conga",
    sourceType: "greenhouse" as const,
    atsIdentifier: "conga",
    baseUrl: "https://boards.greenhouse.io/conga",
    website: null,
  },
  {
    displayName: "Genspark",
    sourceType: "ashby" as const,
    atsIdentifier: "genspark",
    baseUrl: "https://jobs.ashbyhq.com/genspark",
    website: null,
  },
  {
    displayName: "Iterative Health",
    sourceType: "greenhouse" as const,
    atsIdentifier: "iterativehealth",
    baseUrl: "https://boards.greenhouse.io/iterativehealth",
    website: null,
  },
  {
    displayName: "Success Academy",
    sourceType: "greenhouse" as const,
    atsIdentifier: "successacademycharterschool",
    baseUrl: "https://boards.greenhouse.io/successacademycharterschool",
    website: null,
  },
  {
    displayName: "Evio",
    sourceType: "greenhouse" as const,
    atsIdentifier: "evio",
    baseUrl: "https://boards.greenhouse.io/evio",
    website: null,
  },
  {
    displayName: "ClickUp",
    sourceType: "ashby" as const,
    atsIdentifier: "clickup",
    baseUrl: "https://jobs.ashbyhq.com/clickup",
    website: null,
  },
  {
    displayName: "Deducta",
    sourceType: "ashby" as const,
    atsIdentifier: "deducta",
    baseUrl: "https://jobs.ashbyhq.com/deducta",
    website: null,
  },
  {
    displayName: "Genius AI",
    sourceType: "ashby" as const,
    atsIdentifier: "geniusai",
    baseUrl: "https://jobs.ashbyhq.com/geniusai",
    website: null,
  },
  {
    displayName: "Appian",
    sourceType: "greenhouse" as const,
    atsIdentifier: "appian",
    baseUrl: "https://boards.greenhouse.io/appian",
    website: null,
  },
  {
    displayName: "Precision Medicine Group",
    sourceType: "greenhouse" as const,
    atsIdentifier: "precisionmedicinegroup",
    baseUrl: "https://boards.greenhouse.io/precisionmedicinegroup",
    website: null,
  },
  {
    displayName: "Maven Clinic",
    sourceType: "greenhouse" as const,
    atsIdentifier: "mavenclinic",
    baseUrl: "https://boards.greenhouse.io/mavenclinic",
    website: null,
  },
  {
    displayName: "ShipBob",
    sourceType: "greenhouse" as const,
    atsIdentifier: "shipbobinc",
    baseUrl: "https://boards.greenhouse.io/shipbobinc",
    website: null,
  },
  {
    displayName: "Windsor Advantage",
    sourceType: "greenhouse" as const,
    atsIdentifier: "windsoradvantage",
    baseUrl: "https://boards.greenhouse.io/windsoradvantage",
    website: null,
  },
  {
    displayName: "Sapience AI",
    sourceType: "greenhouse" as const,
    atsIdentifier: "sapienceaicorporation",
    baseUrl: "https://boards.greenhouse.io/sapienceaicorporation",
    website: null,
  },
  {
    displayName: "Altana",
    sourceType: "ashby" as const,
    atsIdentifier: "altana",
    baseUrl: "https://jobs.ashbyhq.com/altana",
    website: "https://altana.ai",
  },
  {
    displayName: "Ampersand",
    sourceType: "ashby" as const,
    atsIdentifier: "Ampersand",
    baseUrl: "https://jobs.ashbyhq.com/Ampersand",
    website: null,
  },
  {
    displayName: "Evidence Action",
    sourceType: "workable" as const,
    atsIdentifier: "evidence-action",
    baseUrl: "https://apply.workable.com/evidence-action",
    website: null,
  },
  {
    displayName: "Aboon",
    sourceType: "ashby" as const,
    atsIdentifier: "aboon",
    baseUrl: "https://jobs.ashbyhq.com/aboon",
    website: null,
  },
  {
    displayName: "Numeral",
    sourceType: "ashby" as const,
    atsIdentifier: "numeral",
    baseUrl: "https://jobs.ashbyhq.com/numeral",
    website: null,
  },
  {
    displayName: "CodeRabbit",
    sourceType: "ashby" as const,
    atsIdentifier: "coderabbit",
    baseUrl: "https://jobs.ashbyhq.com/coderabbit",
    website: null,
  },
  {
    displayName: "Socure",
    sourceType: "ashby" as const,
    atsIdentifier: "socure",
    baseUrl: "https://jobs.ashbyhq.com/socure",
    website: null,
  },
  {
    displayName: "C-4 Analytics",
    sourceType: "greenhouse" as const,
    atsIdentifier: "c4analytics",
    baseUrl: "https://boards.greenhouse.io/c4analytics",
    website: null,
  },
  {
    displayName: "Anduril Industries",
    sourceType: "greenhouse" as const,
    atsIdentifier: "andurilindustries",
    baseUrl: "https://boards.greenhouse.io/andurilindustries",
    website: null,
  },
  {
    displayName: "TerraClear",
    sourceType: "greenhouse" as const,
    atsIdentifier: "terraclear",
    baseUrl: "https://boards.greenhouse.io/terraclear",
    website: null,
  },
  {
    displayName: "Angi",
    sourceType: "ashby" as const,
    atsIdentifier: "angi",
    baseUrl: "https://jobs.ashbyhq.com/angi",
    website: null,
  },
  {
    displayName: "Patch My PC",
    sourceType: "lever" as const,
    atsIdentifier: "patchmypc",
    baseUrl: "https://jobs.lever.co/patchmypc",
    website: null,
  },
  {
    displayName: "BKF Engineers",
    sourceType: "workable" as const,
    atsIdentifier: "bkfengineers",
    baseUrl: "https://apply.workable.com/bkfengineers",
    website: null,
  },
  {
    displayName: "Chowbus",
    sourceType: "greenhouse" as const,
    atsIdentifier: "chowbus",
    baseUrl: "https://boards.greenhouse.io/chowbus",
    website: null,
  },
  {
    displayName: "Zip Co",
    sourceType: "greenhouse" as const,
    atsIdentifier: "zipcolimited",
    baseUrl: "https://boards.greenhouse.io/zipcolimited",
    website: null,
  },
  {
    displayName: "CentralReach",
    sourceType: "greenhouse" as const,
    atsIdentifier: "centralreach",
    baseUrl: "https://boards.greenhouse.io/centralreach",
    website: null,
  },
  {
    displayName: "Madhive",
    sourceType: "ashby" as const,
    atsIdentifier: "madhive",
    baseUrl: "https://jobs.ashbyhq.com/madhive",
    website: null,
  },
  {
    displayName: "Synthesia",
    sourceType: "ashby" as const,
    atsIdentifier: "synthesia",
    baseUrl: "https://jobs.ashbyhq.com/synthesia",
    website: null,
  },
  {
    displayName: "LiveRamp",
    sourceType: "ashby" as const,
    atsIdentifier: "liveramp-inc",
    baseUrl: "https://jobs.ashbyhq.com/liveramp-inc",
    website: null,
  },
  {
    displayName: "Meter",
    sourceType: "ashby" as const,
    atsIdentifier: "meter",
    baseUrl: "https://jobs.ashbyhq.com/meter",
    website: null,
  },
  {
    displayName: "Finni Health",
    sourceType: "ashby" as const,
    atsIdentifier: "finni-health",
    baseUrl: "https://jobs.ashbyhq.com/finni-health",
    website: null,
  },
  {
    displayName: "Evergrid",
    sourceType: "ashby" as const,
    atsIdentifier: "evergrid",
    baseUrl: "https://jobs.ashbyhq.com/evergrid",
    website: null,
  },
  {
    displayName: "Drata",
    sourceType: "ashby" as const,
    atsIdentifier: "drata",
    baseUrl: "https://jobs.ashbyhq.com/drata",
    website: null,
  },
  {
    displayName: "NewtonX",
    sourceType: "ashby" as const,
    atsIdentifier: "newtonx",
    baseUrl: "https://jobs.ashbyhq.com/newtonx",
    website: null,
  },
  {
    displayName: "Sodali & Co",
    sourceType: "greenhouse" as const,
    atsIdentifier: "sodali_co",
    baseUrl: "https://boards.greenhouse.io/sodali_co",
    website: null,
  },
  {
    displayName: "Justworks",
    sourceType: "greenhouse" as const,
    atsIdentifier: "justworks",
    baseUrl: "https://boards.greenhouse.io/justworks",
    website: null,
  },
  {
    displayName: "Vultr",
    sourceType: "ashby" as const,
    atsIdentifier: "Vultr",
    baseUrl: "https://jobs.ashbyhq.com/Vultr",
    website: null,
  },
  {
    displayName: "Tiberius Aerospace",
    sourceType: "lever" as const,
    atsIdentifier: "tiberius",
    baseUrl: "https://jobs.lever.co/tiberius",
    website: null,
  },
  {
    displayName: "Revive Media",
    sourceType: "workable" as const,
    atsIdentifier: "revive-media",
    baseUrl: "https://apply.workable.com/revive-media",
    website: null,
  },
  {
    displayName: "Zip",
    sourceType: "ashby" as const,
    atsIdentifier: "zip",
    baseUrl: "https://jobs.ashbyhq.com/zip",
    website: null,
  },
  {
    displayName: "Vaxcyte",
    sourceType: "greenhouse" as const,
    atsIdentifier: "vaxcyte",
    baseUrl: "https://boards.greenhouse.io/vaxcyte",
    website: null,
  },
  {
    displayName: "OneStream",
    sourceType: "greenhouse" as const,
    atsIdentifier: "onestream",
    baseUrl: "https://boards.greenhouse.io/onestream",
    website: null,
  },
  {
    displayName: "Brandlight",
    sourceType: "ashby" as const,
    atsIdentifier: "brandlight",
    baseUrl: "https://jobs.ashbyhq.com/brandlight",
    website: null,
  },
  {
    displayName: "Riverside Insights",
    sourceType: "workable" as const,
    atsIdentifier: "riverside-insights",
    baseUrl: "https://apply.workable.com/riverside-insights",
    website: null,
  },
  {
    displayName: "Manifest",
    sourceType: "greenhouse" as const,
    atsIdentifier: "manifest",
    baseUrl: "https://boards.greenhouse.io/manifest",
    website: null,
  },
  {
    displayName: "Tanium",
    sourceType: "greenhouse" as const,
    atsIdentifier: "tanium",
    baseUrl: "https://boards.greenhouse.io/tanium",
    website: null,
  },
  {
    displayName: "Addepar",
    sourceType: "greenhouse" as const,
    atsIdentifier: "addepar1",
    baseUrl: "https://boards.greenhouse.io/addepar1",
    website: null,
  },
  {
    displayName: "Ping Identity",
    sourceType: "greenhouse" as const,
    atsIdentifier: "pingidentity",
    baseUrl: "https://boards.greenhouse.io/pingidentity",
    website: null,
  },
  {
    displayName: "Ethos Life",
    sourceType: "greenhouse" as const,
    atsIdentifier: "ethoslife",
    baseUrl: "https://boards.greenhouse.io/ethoslife",
    website: null,
  },
  {
    displayName: "Dragos",
    sourceType: "greenhouse" as const,
    atsIdentifier: "dragos",
    baseUrl: "https://boards.greenhouse.io/dragos",
    website: null,
  },
  {
    displayName: "Trilogy Federal",
    sourceType: "lever" as const,
    atsIdentifier: "TrilogyFederal",
    baseUrl: "https://jobs.lever.co/TrilogyFederal",
    website: null,
  },
  {
    displayName: "M9 Solutions",
    sourceType: "greenhouse" as const,
    atsIdentifier: "m9solutions",
    baseUrl: "https://boards.greenhouse.io/m9solutions",
    website: null,
  },
  {
    displayName: "CyberMedia Technologies",
    sourceType: "greenhouse" as const,
    atsIdentifier: "cybermediatechnologies",
    baseUrl: "https://boards.greenhouse.io/cybermediatechnologies",
    website: null,
  },
  {
    displayName: "NineDot Energy",
    sourceType: "greenhouse" as const,
    atsIdentifier: "ninedotholdingsinc",
    baseUrl: "https://boards.greenhouse.io/ninedotholdingsinc",
    website: null,
  },
  {
    displayName: "8090 Solutions",
    sourceType: "ashby" as const,
    atsIdentifier: "8090 Solutions Inc",
    baseUrl: "https://jobs.ashbyhq.com/8090%20Solutions%20Inc",
    website: null,
  },
  {
    displayName: "Nymbus",
    sourceType: "greenhouse" as const,
    atsIdentifier: "nymbusinc",
    baseUrl: "https://boards.greenhouse.io/nymbusinc",
    website: null,
  },
  {
    displayName: "Cutover",
    sourceType: "greenhouse" as const,
    atsIdentifier: "cutover",
    baseUrl: "https://boards.greenhouse.io/cutover",
    website: null,
  },
  {
    displayName: "Databento",
    sourceType: "greenhouse" as const,
    atsIdentifier: "databento",
    baseUrl: "https://boards.greenhouse.io/databento",
    website: null,
  },
  {
    displayName: "Intellistack",
    sourceType: "ashby" as const,
    atsIdentifier: "Intellistack",
    baseUrl: "https://jobs.ashbyhq.com/Intellistack",
    website: null,
  },
  {
    displayName: "Nebius",
    sourceType: "greenhouse" as const,
    atsIdentifier: "nebius",
    baseUrl: "https://boards.greenhouse.io/nebius",
    website: null,
  },
  {
    displayName: "Process Pro Consulting",
    sourceType: "smartrecruiters" as const,
    atsIdentifier: "ProcessProConsulting",
    baseUrl: "https://jobs.smartrecruiters.com/ProcessProConsulting",
    website: null,
  },
  {
    displayName: "Qumulo",
    sourceType: "ashby" as const,
    atsIdentifier: "qumulo",
    baseUrl: "https://jobs.ashbyhq.com/qumulo",
    website: null,
  },
  {
    displayName: "Cape",
    sourceType: "ashby" as const,
    atsIdentifier: "Cape",
    baseUrl: "https://jobs.ashbyhq.com/Cape",
    website: null,
  },
  {
    displayName: "Blend",
    sourceType: "greenhouse" as const,
    atsIdentifier: "blend",
    baseUrl: "https://boards.greenhouse.io/blend",
    website: null,
  },
  {
    displayName: "LlamaIndex",
    sourceType: "ashby" as const,
    atsIdentifier: "llamaindex",
    baseUrl: "https://jobs.ashbyhq.com/llamaindex",
    website: null,
  },
  {
    displayName: "Fireworks AI",
    sourceType: "ashby" as const,
    atsIdentifier: "fireworks",
    baseUrl: "https://jobs.ashbyhq.com/fireworks",
    website: null,
  },
  {
    displayName: "Wealth.com",
    sourceType: "ashby" as const,
    atsIdentifier: "wealth-com",
    baseUrl: "https://jobs.ashbyhq.com/wealth-com",
    website: null,
  },
  {
    displayName: "Risk Ledger",
    sourceType: "greenhouse" as const,
    atsIdentifier: "riskledger",
    baseUrl: "https://boards.greenhouse.io/riskledger",
    website: null,
  },
  {
    displayName: "Aradigm",
    sourceType: "workable" as const,
    atsIdentifier: "aradigm",
    baseUrl: "https://apply.workable.com/aradigm",
    website: null,
  },
  {
    displayName: "Food System Innovations",
    sourceType: "workable" as const,
    atsIdentifier: "foodsysteminnovations",
    baseUrl: "https://apply.workable.com/foodsysteminnovations",
    website: null,
  },
  {
    displayName: "LeanScale",
    sourceType: "ashby" as const,
    atsIdentifier: "leanscale",
    baseUrl: "https://jobs.ashbyhq.com/leanscale",
    website: null,
  },
  {
    displayName: "Color Health",
    sourceType: "ashby" as const,
    atsIdentifier: "color-health",
    baseUrl: "https://jobs.ashbyhq.com/color-health",
    website: null,
  },
  {
    displayName: "Pager Health",
    sourceType: "greenhouse" as const,
    atsIdentifier: "pagerhealth",
    baseUrl: "https://boards.greenhouse.io/pagerhealth",
    website: null,
  },
  {
    displayName: "Procare Solutions",
    sourceType: "greenhouse" as const,
    atsIdentifier: "procaresolutions",
    baseUrl: "https://boards.greenhouse.io/procaresolutions",
    website: null,
  },
  {
    displayName: "RVO Health",
    sourceType: "greenhouse" as const,
    atsIdentifier: "rvohealth",
    baseUrl: "https://boards.greenhouse.io/rvohealth",
    website: null,
  },
  {
    displayName: "Venn",
    sourceType: "greenhouse" as const,
    atsIdentifier: "venncity",
    baseUrl: "https://boards.greenhouse.io/venncity",
    website: null,
  },
  {
    displayName: "ProArch",
    sourceType: "workable" as const,
    atsIdentifier: "proarch-3",
    baseUrl: "https://apply.workable.com/proarch-3",
    website: null,
  },
  {
    displayName: "Applecart",
    sourceType: "greenhouse" as const,
    atsIdentifier: "applecart",
    baseUrl: "https://boards.greenhouse.io/applecart",
    website: null,
  },
  {
    displayName: "EasyLlama",
    sourceType: "ashby" as const,
    atsIdentifier: "easyllama.com",
    baseUrl: "https://jobs.ashbyhq.com/easyllama.com",
    website: null,
  },
  {
    displayName: "The Wonderful Company",
    sourceType: "smartrecruiters" as const,
    atsIdentifier: "TheWonderfulCompany",
    baseUrl: "https://jobs.smartrecruiters.com/TheWonderfulCompany",
    website: null,
  },
  {
    displayName: "Daisy",
    sourceType: "ashby" as const,
    atsIdentifier: "daisy-inc",
    baseUrl: "https://jobs.ashbyhq.com/daisy-inc",
    website: null,
  },
  {
    displayName: "Acoustic",
    sourceType: "workable" as const,
    atsIdentifier: "acoustic-3",
    baseUrl: "https://apply.workable.com/acoustic-3",
    website: null,
  },
  {
    displayName: "Wix",
    sourceType: "smartrecruiters" as const,
    atsIdentifier: "Wix2",
    baseUrl: "https://jobs.smartrecruiters.com/Wix2",
    website: null,
  },
  {
    displayName: "CompanyCam",
    sourceType: "ashby" as const,
    atsIdentifier: "companycam",
    baseUrl: "https://jobs.ashbyhq.com/companycam",
    website: null,
  },
  {
    displayName: "1Password",
    sourceType: "ashby" as const,
    atsIdentifier: "1password",
    baseUrl: "https://jobs.ashbyhq.com/1password",
    website: null,
  },
  {
    displayName: "9fin",
    sourceType: "ashby" as const,
    atsIdentifier: "9fin",
    baseUrl: "https://jobs.ashbyhq.com/9fin",
    website: null,
  },
  {
    displayName: "Aleph",
    sourceType: "ashby" as const,
    atsIdentifier: "aleph",
    baseUrl: "https://jobs.ashbyhq.com/aleph",
    website: null,
  },
  {
    displayName: "Brain Co.",
    sourceType: "ashby" as const,
    atsIdentifier: "brainco",
    baseUrl: "https://jobs.ashbyhq.com/brainco",
    website: null,
  },
  {
    displayName: "Campus",
    sourceType: "ashby" as const,
    atsIdentifier: "campus",
    baseUrl: "https://jobs.ashbyhq.com/campus",
    website: null,
  },
  {
    displayName: "ClassDojo",
    sourceType: "ashby" as const,
    atsIdentifier: "classdojo",
    baseUrl: "https://jobs.ashbyhq.com/classdojo",
    website: null,
  },
  {
    displayName: "HackerOne",
    sourceType: "ashby" as const,
    atsIdentifier: "hackerone",
    baseUrl: "https://jobs.ashbyhq.com/hackerone",
    website: null,
  },
  {
    displayName: "Horizon3 AI",
    sourceType: "ashby" as const,
    atsIdentifier: "horizon3ai",
    baseUrl: "https://jobs.ashbyhq.com/horizon3ai",
    website: null,
  },
  {
    displayName: "livingHR",
    sourceType: "ashby" as const,
    atsIdentifier: "livinghr",
    baseUrl: "https://jobs.ashbyhq.com/livinghr",
    website: null,
  },
  {
    displayName: "Moxie",
    sourceType: "ashby" as const,
    atsIdentifier: "moxie",
    baseUrl: "https://jobs.ashbyhq.com/moxie",
    website: null,
  },
  {
    displayName: "Scan.com",
    sourceType: "ashby" as const,
    atsIdentifier: "scan-com",
    baseUrl: "https://jobs.ashbyhq.com/scan-com",
    website: null,
  },
  {
    displayName: "Semgrep",
    sourceType: "ashby" as const,
    atsIdentifier: "semgrep",
    baseUrl: "https://jobs.ashbyhq.com/semgrep",
    website: null,
  },
  {
    displayName: "Skydio",
    sourceType: "ashby" as const,
    atsIdentifier: "skydio",
    baseUrl: "https://jobs.ashbyhq.com/skydio",
    website: null,
  },
  {
    displayName: "Sparrow",
    sourceType: "ashby" as const,
    atsIdentifier: "sparrow",
    baseUrl: "https://jobs.ashbyhq.com/sparrow",
    website: null,
  },
  {
    displayName: "Standard Bots",
    sourceType: "ashby" as const,
    atsIdentifier: "standardbots",
    baseUrl: "https://jobs.ashbyhq.com/standardbots",
    website: null,
  },
  {
    displayName: "Stream",
    sourceType: "ashby" as const,
    atsIdentifier: "stream",
    baseUrl: "https://jobs.ashbyhq.com/stream",
    website: null,
  },
  {
    displayName: "Taktile",
    sourceType: "ashby" as const,
    atsIdentifier: "taktile",
    baseUrl: "https://jobs.ashbyhq.com/taktile",
    website: null,
  },
  {
    displayName: "thatgamecompany",
    sourceType: "ashby" as const,
    atsIdentifier: "thatgamecompany",
    baseUrl: "https://jobs.ashbyhq.com/thatgamecompany",
    website: null,
  },
  {
    displayName: "Vibe",
    sourceType: "ashby" as const,
    atsIdentifier: "vibe",
    baseUrl: "https://jobs.ashbyhq.com/vibe",
    website: null,
  },
  {
    displayName: "Wrapbook",
    sourceType: "ashby" as const,
    atsIdentifier: "wrapbook",
    baseUrl: "https://jobs.ashbyhq.com/wrapbook",
    website: null,
  },
  {
    displayName: "12twenty",
    sourceType: "greenhouse" as const,
    atsIdentifier: "12twenty",
    baseUrl: "https://boards.greenhouse.io/12twenty",
    website: null,
  },
  {
    displayName: "2K",
    sourceType: "greenhouse" as const,
    atsIdentifier: "2k",
    baseUrl: "https://boards.greenhouse.io/2k",
    website: null,
  },
  {
    displayName: "8am",
    sourceType: "greenhouse" as const,
    atsIdentifier: "affinipay1",
    baseUrl: "https://boards.greenhouse.io/affinipay1",
    website: null,
  },
  {
    displayName: "Agility Robotics",
    sourceType: "greenhouse" as const,
    atsIdentifier: "agilityrobotics",
    baseUrl: "https://boards.greenhouse.io/agilityrobotics",
    website: null,
  },
  {
    displayName: "Align Communications",
    sourceType: "greenhouse" as const,
    atsIdentifier: "align46",
    baseUrl: "https://boards.greenhouse.io/align46",
    website: null,
  },
  {
    displayName: "Alloy",
    sourceType: "greenhouse" as const,
    atsIdentifier: "alloy",
    baseUrl: "https://boards.greenhouse.io/alloy",
    website: null,
  },
  {
    displayName: "Anthropic",
    sourceType: "greenhouse" as const,
    atsIdentifier: "anthropic",
    baseUrl: "https://boards.greenhouse.io/anthropic",
    website: null,
  },
  {
    displayName: "Attentive",
    sourceType: "greenhouse" as const,
    atsIdentifier: "attentive",
    baseUrl: "https://boards.greenhouse.io/attentive",
    website: null,
  },
  {
    displayName: "Avetta",
    sourceType: "greenhouse" as const,
    atsIdentifier: "avetta",
    baseUrl: "https://boards.greenhouse.io/avetta",
    website: null,
  },
  {
    displayName: "BILL",
    sourceType: "greenhouse" as const,
    atsIdentifier: "billcom",
    baseUrl: "https://boards.greenhouse.io/billcom",
    website: null,
  },
  {
    displayName: "Bugcrowd",
    sourceType: "greenhouse" as const,
    atsIdentifier: "bugcrowd",
    baseUrl: "https://boards.greenhouse.io/bugcrowd",
    website: null,
  },
  {
    displayName: "Casechek",
    sourceType: "greenhouse" as const,
    atsIdentifier: "casechek",
    baseUrl: "https://boards.greenhouse.io/casechek",
    website: null,
  },
  {
    displayName: "Clever",
    sourceType: "greenhouse" as const,
    atsIdentifier: "clever",
    baseUrl: "https://boards.greenhouse.io/clever",
    website: null,
  },
  {
    displayName: "Cockroach Labs",
    sourceType: "greenhouse" as const,
    atsIdentifier: "cockroachlabs",
    baseUrl: "https://boards.greenhouse.io/cockroachlabs",
    website: null,
  },
  {
    displayName: "Contentstack",
    sourceType: "greenhouse" as const,
    atsIdentifier: "contentstack",
    baseUrl: "https://boards.greenhouse.io/contentstack",
    website: null,
  },
  {
    displayName: "Cordial",
    sourceType: "greenhouse" as const,
    atsIdentifier: "cordial81",
    baseUrl: "https://boards.greenhouse.io/cordial81",
    website: null,
  },
  {
    displayName: "DEFCON AI",
    sourceType: "greenhouse" as const,
    atsIdentifier: "defcon",
    baseUrl: "https://boards.greenhouse.io/defcon",
    website: null,
  },
  {
    displayName: "Definitive Healthcare",
    sourceType: "greenhouse" as const,
    atsIdentifier: "definitivehc",
    baseUrl: "https://boards.greenhouse.io/definitivehc",
    website: null,
  },
  {
    displayName: "Dr. Squatch",
    sourceType: "greenhouse" as const,
    atsIdentifier: "drsquatch",
    baseUrl: "https://boards.greenhouse.io/drsquatch",
    website: null,
  },
  {
    displayName: "ExtraHop",
    sourceType: "greenhouse" as const,
    atsIdentifier: "extrahopnetworks",
    baseUrl: "https://boards.greenhouse.io/extrahopnetworks",
    website: null,
  },
  {
    displayName: "Fieldwire",
    sourceType: "greenhouse" as const,
    atsIdentifier: "fieldwire",
    baseUrl: "https://boards.greenhouse.io/fieldwire",
    website: null,
  },
  {
    displayName: "Fingerprint",
    sourceType: "greenhouse" as const,
    atsIdentifier: "fingerprint",
    baseUrl: "https://boards.greenhouse.io/fingerprint",
    website: null,
  },
  {
    displayName: "Freenome",
    sourceType: "greenhouse" as const,
    atsIdentifier: "freenome",
    baseUrl: "https://boards.greenhouse.io/freenome",
    website: null,
  },
  {
    displayName: "GFiber",
    sourceType: "greenhouse" as const,
    atsIdentifier: "googlefiber",
    baseUrl: "https://boards.greenhouse.io/googlefiber",
    website: null,
  },
  {
    displayName: "Groupon",
    sourceType: "greenhouse" as const,
    atsIdentifier: "groupon",
    baseUrl: "https://boards.greenhouse.io/groupon",
    website: null,
  },
  {
    displayName: "Hypori",
    sourceType: "greenhouse" as const,
    atsIdentifier: "hypori",
    baseUrl: "https://boards.greenhouse.io/hypori",
    website: null,
  },
  {
    displayName: "InvoiceCloud",
    sourceType: "greenhouse" as const,
    atsIdentifier: "invoicecloud",
    baseUrl: "https://boards.greenhouse.io/invoicecloud",
    website: null,
  },
  {
    displayName: "Lob",
    sourceType: "greenhouse" as const,
    atsIdentifier: "lob",
    baseUrl: "https://boards.greenhouse.io/lob",
    website: null,
  },
  {
    displayName: "Merge",
    sourceType: "greenhouse" as const,
    atsIdentifier: "mergeworld",
    baseUrl: "https://boards.greenhouse.io/mergeworld",
    website: null,
  },
  {
    displayName: "MongoDB",
    sourceType: "greenhouse" as const,
    atsIdentifier: "mongodb",
    baseUrl: "https://boards.greenhouse.io/mongodb",
    website: null,
  },
  {
    displayName: "Natera",
    sourceType: "greenhouse" as const,
    atsIdentifier: "natera",
    baseUrl: "https://boards.greenhouse.io/natera",
    website: null,
  },
  {
    displayName: "NetBrain",
    sourceType: "greenhouse" as const,
    atsIdentifier: "netbrain",
    baseUrl: "https://boards.greenhouse.io/netbrain",
    website: null,
  },
  {
    displayName: "Omada Health",
    sourceType: "greenhouse" as const,
    atsIdentifier: "omadahealth",
    baseUrl: "https://boards.greenhouse.io/omadahealth",
    website: null,
  },
  {
    displayName: "OpenSesame",
    sourceType: "greenhouse" as const,
    atsIdentifier: "opensesame",
    baseUrl: "https://boards.greenhouse.io/opensesame",
    website: null,
  },
  {
    displayName: "Ōura",
    sourceType: "greenhouse" as const,
    atsIdentifier: "oura",
    baseUrl: "https://boards.greenhouse.io/oura",
    website: null,
  },
  {
    displayName: "Per Scholas",
    sourceType: "greenhouse" as const,
    atsIdentifier: "perscholashires",
    baseUrl: "https://boards.greenhouse.io/perscholashires",
    website: null,
  },
  {
    displayName: "Red Cell Partners",
    sourceType: "greenhouse" as const,
    atsIdentifier: "redcellpartners",
    baseUrl: "https://boards.greenhouse.io/redcellpartners",
    website: null,
  },
  {
    displayName: "Red Ventures",
    sourceType: "greenhouse" as const,
    atsIdentifier: "redventures",
    baseUrl: "https://boards.greenhouse.io/redventures",
    website: null,
  },
  {
    displayName: "RQD Clearing",
    sourceType: "greenhouse" as const,
    atsIdentifier: "rqdclearingllc",
    baseUrl: "https://boards.greenhouse.io/rqdclearingllc",
    website: null,
  },
  {
    displayName: "RxSense",
    sourceType: "greenhouse" as const,
    atsIdentifier: "rxsense",
    baseUrl: "https://boards.greenhouse.io/rxsense",
    website: null,
  },
  {
    displayName: "Snorkel AI",
    sourceType: "greenhouse" as const,
    atsIdentifier: "snorkelai",
    baseUrl: "https://boards.greenhouse.io/snorkelai",
    website: null,
  },
  {
    displayName: "Sollis Health",
    sourceType: "greenhouse" as const,
    atsIdentifier: "sollishealth",
    baseUrl: "https://boards.greenhouse.io/sollishealth",
    website: null,
  },
  {
    displayName: "Splash Financial",
    sourceType: "greenhouse" as const,
    atsIdentifier: "splashfinancial",
    baseUrl: "https://boards.greenhouse.io/splashfinancial",
    website: null,
  },
  {
    displayName: "Syndigo",
    sourceType: "greenhouse" as const,
    atsIdentifier: "syndigo",
    baseUrl: "https://boards.greenhouse.io/syndigo",
    website: null,
  },
  {
    displayName: "Toast",
    sourceType: "greenhouse" as const,
    atsIdentifier: "toast",
    baseUrl: "https://boards.greenhouse.io/toast",
    website: null,
  },
  {
    displayName: "Tulip",
    sourceType: "greenhouse" as const,
    atsIdentifier: "tulip",
    baseUrl: "https://boards.greenhouse.io/tulip",
    website: null,
  },
  {
    displayName: "Updater",
    sourceType: "greenhouse" as const,
    atsIdentifier: "updater",
    baseUrl: "https://boards.greenhouse.io/updater",
    website: null,
  },
  {
    displayName: "UpKeep",
    sourceType: "greenhouse" as const,
    atsIdentifier: "upkeep",
    baseUrl: "https://boards.greenhouse.io/upkeep",
    website: null,
  },
  {
    displayName: "Waymark",
    sourceType: "greenhouse" as const,
    atsIdentifier: "waymark",
    baseUrl: "https://boards.greenhouse.io/waymark",
    website: null,
  },
  {
    displayName: "Yoodli",
    sourceType: "greenhouse" as const,
    atsIdentifier: "yoodliinc",
    baseUrl: "https://boards.greenhouse.io/yoodliinc",
    website: null,
  },
  {
    displayName: "ZipRecruiter",
    sourceType: "greenhouse" as const,
    atsIdentifier: "ziprecruiter",
    baseUrl: "https://boards.greenhouse.io/ziprecruiter",
    website: null,
  },
  {
    displayName: "Athlete to Athlete",
    sourceType: "lever" as const,
    atsIdentifier: "athletetoathlete",
    baseUrl: "https://jobs.lever.co/athletetoathlete",
    website: null,
  },
  {
    displayName: "Azul",
    sourceType: "lever" as const,
    atsIdentifier: "azul",
    baseUrl: "https://jobs.lever.co/azul",
    website: null,
  },
  {
    displayName: "Berkshire Hathaway Homestate",
    sourceType: "lever" as const,
    atsIdentifier: "bhhc",
    baseUrl: "https://jobs.lever.co/bhhc",
    website: null,
  },
  {
    displayName: "Cents",
    sourceType: "lever" as const,
    atsIdentifier: "cents",
    baseUrl: "https://jobs.lever.co/cents",
    website: null,
  },
  {
    displayName: "ChowNow",
    sourceType: "lever" as const,
    atsIdentifier: "chownow",
    baseUrl: "https://jobs.lever.co/chownow",
    website: null,
  },
  {
    displayName: "Dun & Bradstreet",
    sourceType: "lever" as const,
    atsIdentifier: "dnb",
    baseUrl: "https://jobs.lever.co/dnb",
    website: null,
  },
  {
    displayName: "Entrata",
    sourceType: "lever" as const,
    atsIdentifier: "entrata",
    baseUrl: "https://jobs.lever.co/entrata",
    website: null,
  },
  {
    displayName: "Gridware",
    sourceType: "lever" as const,
    atsIdentifier: "gridware",
    baseUrl: "https://jobs.lever.co/gridware",
    website: null,
  },
  {
    displayName: "Mainspring Energy",
    sourceType: "lever" as const,
    atsIdentifier: "mainspringenergy",
    baseUrl: "https://jobs.lever.co/mainspringenergy",
    website: null,
  },
  {
    displayName: "Match Group",
    sourceType: "lever" as const,
    atsIdentifier: "matchgroup",
    baseUrl: "https://jobs.lever.co/matchgroup",
    website: null,
  },
  {
    displayName: "Metabase",
    sourceType: "lever" as const,
    atsIdentifier: "metabase",
    baseUrl: "https://jobs.lever.co/metabase",
    website: null,
  },
  {
    displayName: "Mitek Systems",
    sourceType: "lever" as const,
    atsIdentifier: "miteksystems-2",
    baseUrl: "https://jobs.lever.co/miteksystems-2",
    website: null,
  },
  {
    displayName: "NRI North America",
    sourceType: "lever" as const,
    atsIdentifier: "corebts",
    baseUrl: "https://jobs.lever.co/corebts",
    website: null,
  },
  {
    displayName: "Pigment",
    sourceType: "lever" as const,
    atsIdentifier: "pigment",
    baseUrl: "https://jobs.lever.co/pigment",
    website: null,
  },
  {
    displayName: "Protolabs",
    sourceType: "lever" as const,
    atsIdentifier: "protolabs",
    baseUrl: "https://jobs.lever.co/protolabs",
    website: null,
  },
  {
    displayName: "rePurpose Global",
    sourceType: "lever" as const,
    atsIdentifier: "repurposeglobal",
    baseUrl: "https://jobs.lever.co/repurposeglobal",
    website: null,
  },
  {
    displayName: "Serverfarm",
    sourceType: "lever" as const,
    atsIdentifier: "serverfarm",
    baseUrl: "https://jobs.lever.co/serverfarm",
    website: null,
  },
  {
    displayName: "Terra",
    sourceType: "lever" as const,
    atsIdentifier: "terrahq",
    baseUrl: "https://jobs.lever.co/terrahq",
    website: null,
  },
  {
    displayName: "US Mobile",
    sourceType: "lever" as const,
    atsIdentifier: "USMobile",
    baseUrl: "https://jobs.lever.co/USMobile",
    website: null,
  },
  {
    displayName: "VergeSense",
    sourceType: "lever" as const,
    atsIdentifier: "vergesense",
    baseUrl: "https://jobs.lever.co/vergesense",
    website: null,
  },
  {
    displayName: "WorkWave",
    sourceType: "lever" as const,
    atsIdentifier: "workwave",
    baseUrl: "https://jobs.lever.co/workwave",
    website: null,
  },
  {
    displayName: "Zoox",
    sourceType: "lever" as const,
    atsIdentifier: "zoox",
    baseUrl: "https://jobs.lever.co/zoox",
    website: null,
  },
  {
    displayName: "Sentient Industries",
    sourceType: "workable" as const,
    atsIdentifier: "sentient-industries",
    baseUrl: "https://apply.workable.com/sentient-industries",
    website: null,
  },
  {
    displayName: "Veritus",
    sourceType: "ashby" as const,
    atsIdentifier: "veritus",
    baseUrl: "https://jobs.ashbyhq.com/veritus",
    website: "https://veritus.com",
  },
  {
    displayName: "Engine",
    sourceType: "greenhouse" as const,
    atsIdentifier: "engine",
    baseUrl: "https://boards.greenhouse.io/engine",
    website: "https://engine.com",
  },
  {
    displayName: "Liaison",
    sourceType: "greenhouse" as const,
    atsIdentifier: "liaisoninternational",
    baseUrl: "https://boards.greenhouse.io/liaisoninternational",
    website: "https://www.liaisonedu.com",
  },
  {
    displayName: "Comfrt",
    sourceType: "greenhouse" as const,
    atsIdentifier: "comfrt",
    baseUrl: "https://boards.greenhouse.io/comfrt",
    website: null,
  },
  {
    displayName: "IDT",
    sourceType: "lever" as const,
    atsIdentifier: "idt",
    baseUrl: "https://jobs.lever.co/idt",
    website: "https://www.idt.net",
  },
  {
    displayName: "Rithum",
    sourceType: "greenhouse" as const,
    atsIdentifier: "rithum",
    baseUrl: "https://boards.greenhouse.io/rithum",
    website: "https://www.rithum.com",
  },
  {
    displayName: "Commonwealth Fusion Systems",
    sourceType: "lever" as const,
    atsIdentifier: "cfsenergy",
    baseUrl: "https://jobs.lever.co/cfsenergy",
    website: "https://cfs.energy",
  },
  {
    displayName: "Taskrabbit",
    sourceType: "greenhouse" as const,
    atsIdentifier: "taskrabbit",
    baseUrl: "https://boards.greenhouse.io/taskrabbit",
    website: "https://www.taskrabbit.com",
  },
  {
    displayName: "AppFolio Inc",
    sourceType: "ashby" as const,
    atsIdentifier: "appfolio",
    baseUrl: "https://jobs.ashbyhq.com/appfolio",
    website: null,
  },
  {
    displayName: "avk",
    sourceType: "ashby" as const,
    atsIdentifier: "avk",
    baseUrl: "https://jobs.ashbyhq.com/avk",
    website: null,
  },
  {
    displayName: "Clasp",
    sourceType: "ashby" as const,
    atsIdentifier: "clasp",
    baseUrl: "https://jobs.ashbyhq.com/clasp",
    website: null,
  },
  {
    displayName: "Clera",
    sourceType: "ashby" as const,
    atsIdentifier: "Clera",
    baseUrl: "https://jobs.ashbyhq.com/Clera",
    website: null,
  },
  {
    displayName: "DeepJudge",
    sourceType: "ashby" as const,
    atsIdentifier: "deepjudge",
    baseUrl: "https://jobs.ashbyhq.com/deepjudge",
    website: null,
  },
  {
    displayName: "Discern Inc.",
    sourceType: "ashby" as const,
    atsIdentifier: "Discern",
    baseUrl: "https://jobs.ashbyhq.com/Discern",
    website: null,
  },
  {
    displayName: "DoorLoop",
    sourceType: "ashby" as const,
    atsIdentifier: "doorloop",
    baseUrl: "https://jobs.ashbyhq.com/doorloop",
    website: null,
  },
  {
    displayName: "EGYM",
    sourceType: "ashby" as const,
    atsIdentifier: "egym",
    baseUrl: "https://jobs.ashbyhq.com/egym",
    website: null,
  },
  {
    displayName: "Euphoric Global",
    sourceType: "ashby" as const,
    atsIdentifier: "euphoric",
    baseUrl: "https://jobs.ashbyhq.com/euphoric",
    website: null,
  },
  {
    displayName: "Freed",
    sourceType: "ashby" as const,
    atsIdentifier: "freed",
    baseUrl: "https://jobs.ashbyhq.com/freed",
    website: null,
  },
  {
    displayName: "Gorgias",
    sourceType: "ashby" as const,
    atsIdentifier: "gorgias",
    baseUrl: "https://jobs.ashbyhq.com/gorgias",
    website: null,
  },
  {
    displayName: "insitro",
    sourceType: "ashby" as const,
    atsIdentifier: "insitro",
    baseUrl: "https://jobs.ashbyhq.com/insitro",
    website: null,
  },
  {
    displayName: "Kamiwaza AI",
    sourceType: "ashby" as const,
    atsIdentifier: "kamiwaza",
    baseUrl: "https://jobs.ashbyhq.com/kamiwaza",
    website: null,
  },
  {
    displayName: "Kontakt.io",
    sourceType: "ashby" as const,
    atsIdentifier: "kontakt",
    baseUrl: "https://jobs.ashbyhq.com/kontakt",
    website: null,
  },
  {
    displayName: "LogicGate",
    sourceType: "ashby" as const,
    atsIdentifier: "LogicGate",
    baseUrl: "https://jobs.ashbyhq.com/LogicGate",
    website: null,
  },
  {
    displayName: "Lumos",
    sourceType: "ashby" as const,
    atsIdentifier: "lumos",
    baseUrl: "https://jobs.ashbyhq.com/lumos",
    website: null,
  },
  {
    displayName: "Miter",
    sourceType: "ashby" as const,
    atsIdentifier: "miter",
    baseUrl: "https://jobs.ashbyhq.com/miter",
    website: null,
  },
  {
    displayName: "Neko Health",
    sourceType: "ashby" as const,
    atsIdentifier: "neko-health",
    baseUrl: "https://jobs.ashbyhq.com/neko-health",
    website: null,
  },
  {
    displayName: "Office Hours",
    sourceType: "ashby" as const,
    atsIdentifier: "office-hours",
    baseUrl: "https://jobs.ashbyhq.com/office-hours",
    website: null,
  },
  {
    displayName: "parere-advisory",
    sourceType: "ashby" as const,
    atsIdentifier: "parere-advisory",
    baseUrl: "https://jobs.ashbyhq.com/parere-advisory",
    website: null,
  },
  {
    displayName: "Procurement Sciences",
    sourceType: "ashby" as const,
    atsIdentifier: "procurementsciences",
    baseUrl: "https://jobs.ashbyhq.com/procurementsciences",
    website: null,
  },
  {
    displayName: "Remarcable, Inc.",
    sourceType: "ashby" as const,
    atsIdentifier: "remarcable-inc",
    baseUrl: "https://jobs.ashbyhq.com/remarcable-inc",
    website: null,
  },
  {
    displayName: "ServiceTitan",
    sourceType: "ashby" as const,
    atsIdentifier: "ServiceTitan",
    baseUrl: "https://jobs.ashbyhq.com/ServiceTitan",
    website: null,
  },
  {
    displayName: "shield",
    sourceType: "ashby" as const,
    atsIdentifier: "shield",
    baseUrl: "https://jobs.ashbyhq.com/shield",
    website: null,
  },
  {
    displayName: "SimpleClosure",
    sourceType: "ashby" as const,
    atsIdentifier: "simpleclosure",
    baseUrl: "https://jobs.ashbyhq.com/simpleclosure",
    website: null,
  },
  {
    displayName: "SpotOn",
    sourceType: "ashby" as const,
    atsIdentifier: "spoton",
    baseUrl: "https://jobs.ashbyhq.com/spoton",
    website: null,
  },
  {
    displayName: "Upvest",
    sourceType: "ashby" as const,
    atsIdentifier: "upvest",
    baseUrl: "https://jobs.ashbyhq.com/upvest",
    website: null,
  },
  {
    displayName: "Vocca",
    sourceType: "ashby" as const,
    atsIdentifier: "vocca",
    baseUrl: "https://jobs.ashbyhq.com/vocca",
    website: null,
  },
  {
    displayName: "WorkOS",
    sourceType: "ashby" as const,
    atsIdentifier: "workos",
    baseUrl: "https://jobs.ashbyhq.com/workos",
    website: null,
  },
  {
    displayName: "Accenture Federal Services",
    sourceType: "greenhouse" as const,
    atsIdentifier: "accenturefederalservices",
    baseUrl: "https://boards.greenhouse.io/accenturefederalservices",
    website: null,
  },
  {
    displayName: "ACLU - National Office",
    sourceType: "greenhouse" as const,
    atsIdentifier: "aclu",
    baseUrl: "https://boards.greenhouse.io/aclu",
    website: null,
  },
  {
    displayName: "Augury",
    sourceType: "greenhouse" as const,
    atsIdentifier: "augury",
    baseUrl: "https://boards.greenhouse.io/augury",
    website: null,
  },
  {
    displayName: "B-Stock",
    sourceType: "greenhouse" as const,
    atsIdentifier: "bstocksolutions",
    baseUrl: "https://boards.greenhouse.io/bstocksolutions",
    website: null,
  },
  {
    displayName: "BVNK",
    sourceType: "greenhouse" as const,
    atsIdentifier: "bvnk",
    baseUrl: "https://boards.greenhouse.io/bvnk",
    website: null,
  },
  {
    displayName: "CarGurus",
    sourceType: "greenhouse" as const,
    atsIdentifier: "cargurus",
    baseUrl: "https://boards.greenhouse.io/cargurus",
    website: null,
  },
  {
    displayName: "Coast",
    sourceType: "greenhouse" as const,
    atsIdentifier: "coast",
    baseUrl: "https://boards.greenhouse.io/coast",
    website: null,
  },
  {
    displayName: "Collibra",
    sourceType: "greenhouse" as const,
    atsIdentifier: "collibra",
    baseUrl: "https://boards.greenhouse.io/collibra",
    website: null,
  },
  {
    displayName: "Corcept Therapeutics",
    sourceType: "greenhouse" as const,
    atsIdentifier: "corcepttherapeutics",
    baseUrl: "https://boards.greenhouse.io/corcepttherapeutics",
    website: null,
  },
  {
    displayName: "CoreWeave",
    sourceType: "greenhouse" as const,
    atsIdentifier: "coreweave",
    baseUrl: "https://boards.greenhouse.io/coreweave",
    website: null,
  },
  {
    displayName: "D2L",
    sourceType: "greenhouse" as const,
    atsIdentifier: "d2l",
    baseUrl: "https://boards.greenhouse.io/d2l",
    website: null,
  },
  {
    displayName: "DigitalOcean",
    sourceType: "greenhouse" as const,
    atsIdentifier: "digitalocean98",
    baseUrl: "https://boards.greenhouse.io/digitalocean98",
    website: null,
  },
  {
    displayName: "EarnIn",
    sourceType: "greenhouse" as const,
    atsIdentifier: "earnin",
    baseUrl: "https://boards.greenhouse.io/earnin",
    website: null,
  },
  {
    displayName: "eclipsespace",
    sourceType: "greenhouse" as const,
    atsIdentifier: "eclipsespace",
    baseUrl: "https://boards.greenhouse.io/eclipsespace",
    website: null,
  },
  {
    displayName: "Enumerate",
    sourceType: "greenhouse" as const,
    atsIdentifier: "enumerate",
    baseUrl: "https://boards.greenhouse.io/enumerate",
    website: null,
  },
  {
    displayName: "Extend",
    sourceType: "greenhouse" as const,
    atsIdentifier: "extend",
    baseUrl: "https://boards.greenhouse.io/extend",
    website: null,
  },
  {
    displayName: "Faire",
    sourceType: "greenhouse" as const,
    atsIdentifier: "faire",
    baseUrl: "https://boards.greenhouse.io/faire",
    website: null,
  },
  {
    displayName: "Fairmarkit",
    sourceType: "greenhouse" as const,
    atsIdentifier: "fairmarkit",
    baseUrl: "https://boards.greenhouse.io/fairmarkit",
    website: null,
  },
  {
    displayName: "Fastly",
    sourceType: "greenhouse" as const,
    atsIdentifier: "fastly",
    baseUrl: "https://boards.greenhouse.io/fastly",
    website: null,
  },
  {
    displayName: "Formic",
    sourceType: "greenhouse" as const,
    atsIdentifier: "formic",
    baseUrl: "https://boards.greenhouse.io/formic",
    website: null,
  },
  {
    displayName: "Hearst",
    sourceType: "greenhouse" as const,
    atsIdentifier: "hearst",
    baseUrl: "https://boards.greenhouse.io/hearst",
    website: null,
  },
  {
    displayName: "Hillel International",
    sourceType: "greenhouse" as const,
    atsIdentifier: "hillel",
    baseUrl: "https://boards.greenhouse.io/hillel",
    website: null,
  },
  {
    displayName: "Honeycomb Insurance",
    sourceType: "greenhouse" as const,
    atsIdentifier: "honeycombinsurance",
    baseUrl: "https://boards.greenhouse.io/honeycombinsurance",
    website: null,
  },
  {
    displayName: "Housecall Pro",
    sourceType: "greenhouse" as const,
    atsIdentifier: "housecall",
    baseUrl: "https://boards.greenhouse.io/housecall",
    website: null,
  },
  {
    displayName: "Industrial Electric Mfg.",
    sourceType: "greenhouse" as const,
    atsIdentifier: "industrialelectricmanufacturing",
    baseUrl: "https://boards.greenhouse.io/industrialelectricmanufacturing",
    website: null,
  },
  {
    displayName: "Integrated Specialty Coverages, LLC",
    sourceType: "greenhouse" as const,
    atsIdentifier: "isccareers",
    baseUrl: "https://boards.greenhouse.io/isccareers",
    website: null,
  },
  {
    displayName: "Kalles Group",
    sourceType: "greenhouse" as const,
    atsIdentifier: "kallesgroup",
    baseUrl: "https://boards.greenhouse.io/kallesgroup",
    website: null,
  },
  {
    displayName: "Kinder's",
    sourceType: "greenhouse" as const,
    atsIdentifier: "kinders",
    baseUrl: "https://boards.greenhouse.io/kinders",
    website: null,
  },
  {
    displayName: "Lattice",
    sourceType: "greenhouse" as const,
    atsIdentifier: "lattice",
    baseUrl: "https://boards.greenhouse.io/lattice",
    website: null,
  },
  {
    displayName: "Lightmatter",
    sourceType: "greenhouse" as const,
    atsIdentifier: "lightmatter",
    baseUrl: "https://boards.greenhouse.io/lightmatter",
    website: null,
  },
  {
    displayName: "Liquid I.V.",
    sourceType: "greenhouse" as const,
    atsIdentifier: "liquidiv",
    baseUrl: "https://boards.greenhouse.io/liquidiv",
    website: null,
  },
  {
    displayName: "Little Spoon",
    sourceType: "greenhouse" as const,
    atsIdentifier: "littlespoon",
    baseUrl: "https://boards.greenhouse.io/littlespoon",
    website: null,
  },
  {
    displayName: "Lyft",
    sourceType: "greenhouse" as const,
    atsIdentifier: "lyft",
    baseUrl: "https://boards.greenhouse.io/lyft",
    website: null,
  },
  {
    displayName: "Netradyne",
    sourceType: "greenhouse" as const,
    atsIdentifier: "netradyne",
    baseUrl: "https://boards.greenhouse.io/netradyne",
    website: null,
  },
  {
    displayName: "Orca Security",
    sourceType: "greenhouse" as const,
    atsIdentifier: "orcasecurity",
    baseUrl: "https://boards.greenhouse.io/orcasecurity",
    website: null,
  },
  {
    displayName: "Oruka Therapeutics",
    sourceType: "greenhouse" as const,
    atsIdentifier: "oruka",
    baseUrl: "https://boards.greenhouse.io/oruka",
    website: null,
  },
  {
    displayName: "PubNub",
    sourceType: "greenhouse" as const,
    atsIdentifier: "pubnub",
    baseUrl: "https://boards.greenhouse.io/pubnub",
    website: null,
  },
  {
    displayName: "Qualtrics",
    sourceType: "greenhouse" as const,
    atsIdentifier: "qualtrics",
    baseUrl: "https://boards.greenhouse.io/qualtrics",
    website: null,
  },
  {
    displayName: "RE:BUILD",
    sourceType: "greenhouse" as const,
    atsIdentifier: "rebuildmanufacturing",
    baseUrl: "https://boards.greenhouse.io/rebuildmanufacturing",
    website: null,
  },
  {
    displayName: "Rithum LinkedIn Board",
    sourceType: "greenhouse" as const,
    atsIdentifier: "rithumliboard",
    baseUrl: "https://boards.greenhouse.io/rithumliboard",
    website: null,
  },
  {
    displayName: "Robinhood",
    sourceType: "greenhouse" as const,
    atsIdentifier: "robinhood",
    baseUrl: "https://boards.greenhouse.io/robinhood",
    website: null,
  },
  {
    displayName: "Roofstock",
    sourceType: "greenhouse" as const,
    atsIdentifier: "roofstock",
    baseUrl: "https://boards.greenhouse.io/roofstock",
    website: null,
  },
  {
    displayName: "Saxbys",
    sourceType: "greenhouse" as const,
    atsIdentifier: "saxbys",
    baseUrl: "https://boards.greenhouse.io/saxbys",
    website: null,
  },
  {
    displayName: "SeatGeek",
    sourceType: "greenhouse" as const,
    atsIdentifier: "seatgeek",
    baseUrl: "https://boards.greenhouse.io/seatgeek",
    website: null,
  },
  {
    displayName: "Setpoint",
    sourceType: "greenhouse" as const,
    atsIdentifier: "setpoint",
    baseUrl: "https://boards.greenhouse.io/setpoint",
    website: null,
  },
  {
    displayName: "Shift5",
    sourceType: "greenhouse" as const,
    atsIdentifier: "shift5",
    baseUrl: "https://boards.greenhouse.io/shift5",
    website: null,
  },
  {
    displayName: "ShopMy",
    sourceType: "greenhouse" as const,
    atsIdentifier: "shopmy",
    baseUrl: "https://boards.greenhouse.io/shopmy",
    website: null,
  },
  {
    displayName: "StackAdapt",
    sourceType: "greenhouse" as const,
    atsIdentifier: "stackadapt",
    baseUrl: "https://boards.greenhouse.io/stackadapt",
    website: null,
  },
  {
    displayName: "Triumvirate Environmental",
    sourceType: "greenhouse" as const,
    atsIdentifier: "triumvirateenvironmental",
    baseUrl: "https://boards.greenhouse.io/triumvirateenvironmental",
    website: null,
  },
  {
    displayName: "Upstream Rehabilitation",
    sourceType: "greenhouse" as const,
    atsIdentifier: "urpt",
    baseUrl: "https://boards.greenhouse.io/urpt",
    website: null,
  },
  {
    displayName: "VIA",
    sourceType: "greenhouse" as const,
    atsIdentifier: "via",
    baseUrl: "https://boards.greenhouse.io/via",
    website: null,
  },
  {
    displayName: "VulnCheck",
    sourceType: "greenhouse" as const,
    atsIdentifier: "vulncheck",
    baseUrl: "https://boards.greenhouse.io/vulncheck",
    website: null,
  },
  {
    displayName: "Contact Government Services, LLC",
    sourceType: "lever" as const,
    atsIdentifier: "cgsfederal",
    baseUrl: "https://jobs.lever.co/cgsfederal",
    website: null,
  },
  {
    displayName: "Crypto.com",
    sourceType: "lever" as const,
    atsIdentifier: "crypto",
    baseUrl: "https://jobs.lever.co/crypto",
    website: null,
  },
  {
    displayName: "HHAeXchange",
    sourceType: "lever" as const,
    atsIdentifier: "hhaexchange",
    baseUrl: "https://jobs.lever.co/hhaexchange",
    website: null,
  },
  {
    displayName: "HONK",
    sourceType: "lever" as const,
    atsIdentifier: "honkforhelp",
    baseUrl: "https://jobs.lever.co/honkforhelp",
    website: null,
  },
  {
    displayName: "Hot Topic & BoxLunch",
    sourceType: "lever" as const,
    atsIdentifier: "hottopic",
    baseUrl: "https://jobs.lever.co/hottopic",
    website: null,
  },
  {
    displayName: "Loop",
    sourceType: "lever" as const,
    atsIdentifier: "loopreturns",
    baseUrl: "https://jobs.lever.co/loopreturns",
    website: null,
  },
  {
    displayName: "nitra",
    sourceType: "lever" as const,
    atsIdentifier: "nitra",
    baseUrl: "https://jobs.lever.co/nitra",
    website: null,
  },
  {
    displayName: "Peerspace",
    sourceType: "lever" as const,
    atsIdentifier: "peerspace",
    baseUrl: "https://jobs.lever.co/peerspace",
    website: null,
  },
  {
    displayName: "PingWind",
    sourceType: "lever" as const,
    atsIdentifier: "pingwind",
    baseUrl: "https://jobs.lever.co/pingwind",
    website: null,
  },
  {
    displayName: "RAVL",
    sourceType: "lever" as const,
    atsIdentifier: "ravl_io",
    baseUrl: "https://jobs.lever.co/ravl_io",
    website: null,
  },
  {
    displayName: "Sitetracker",
    sourceType: "lever" as const,
    atsIdentifier: "sitetracker",
    baseUrl: "https://jobs.lever.co/sitetracker",
    website: null,
  },
  {
    displayName: "Sprinto",
    sourceType: "lever" as const,
    atsIdentifier: "Sprinto",
    baseUrl: "https://jobs.lever.co/Sprinto",
    website: null,
  },
  {
    displayName: "veeva",
    sourceType: "lever" as const,
    atsIdentifier: "veeva",
    baseUrl: "https://jobs.lever.co/veeva",
    website: null,
  },
  {
    displayName: "DREAM",
    sourceType: "lever" as const,
    atsIdentifier: "wearedream",
    baseUrl: "https://jobs.lever.co/wearedream",
    website: null,
  },
  {
    displayName: "Keenfinity",
    sourceType: "smartrecruiters" as const,
    atsIdentifier: "Keenfinity",
    baseUrl: "https://jobs.smartrecruiters.com/Keenfinity",
    website: null,
  },
  {
    displayName: "Kohr Consulting",
    sourceType: "smartrecruiters" as const,
    atsIdentifier: "KohrConsulting",
    baseUrl: "https://jobs.smartrecruiters.com/KohrConsulting",
    website: null,
  },
  {
    displayName: "Smiths Group",
    sourceType: "smartrecruiters" as const,
    atsIdentifier: "SmithsGroup2",
    baseUrl: "https://jobs.smartrecruiters.com/SmithsGroup2",
    website: null,
  },
  {
    displayName: "Ace IT Careers",
    sourceType: "workable" as const,
    atsIdentifier: "ace-it-careers-1",
    baseUrl: "https://apply.workable.com/ace-it-careers-1",
    website: null,
  },
  {
    displayName: "Aran Industries",
    sourceType: "workable" as const,
    atsIdentifier: "aran-industries-1",
    baseUrl: "https://apply.workable.com/aran-industries-1",
    website: null,
  },
  {
    displayName: "Aretum",
    sourceType: "workable" as const,
    atsIdentifier: "aretum",
    baseUrl: "https://apply.workable.com/aretum",
    website: null,
  },
  {
    displayName: "BreachLock",
    sourceType: "workable" as const,
    atsIdentifier: "breachlock",
    baseUrl: "https://apply.workable.com/breachlock",
    website: null,
  },
  {
    displayName: "Christie",
    sourceType: "workable" as const,
    atsIdentifier: "christie-lites-3",
    baseUrl: "https://apply.workable.com/christie-lites-3",
    website: null,
  },
  {
    displayName: "Coursedog",
    sourceType: "workable" as const,
    atsIdentifier: "coursedog-1",
    baseUrl: "https://apply.workable.com/coursedog-1",
    website: null,
  },
  {
    displayName: "Cydcor",
    sourceType: "workable" as const,
    atsIdentifier: "cydcor",
    baseUrl: "https://apply.workable.com/cydcor",
    website: null,
  },
  {
    displayName: "evotek-1",
    sourceType: "workable" as const,
    atsIdentifier: "evotek-1",
    baseUrl: "https://apply.workable.com/evotek-1",
    website: null,
  },
  {
    displayName: "Exerizon",
    sourceType: "workable" as const,
    atsIdentifier: "exerizon",
    baseUrl: "https://apply.workable.com/exerizon",
    website: null,
  },
  {
    displayName: "Expereo",
    sourceType: "workable" as const,
    atsIdentifier: "expereo",
    baseUrl: "https://apply.workable.com/expereo",
    website: null,
  },
  {
    displayName: "FlowX.AI",
    sourceType: "workable" as const,
    atsIdentifier: "flowxai",
    baseUrl: "https://apply.workable.com/flowxai",
    website: null,
  },
  {
    displayName: "Future Publishing",
    sourceType: "workable" as const,
    atsIdentifier: "futureplc",
    baseUrl: "https://apply.workable.com/futureplc",
    website: null,
  },
  {
    displayName: "FutureSearch",
    sourceType: "workable" as const,
    atsIdentifier: "futuresearch",
    baseUrl: "https://apply.workable.com/futuresearch",
    website: null,
  },
  {
    displayName: "HTB Group",
    sourceType: "workable" as const,
    atsIdentifier: "htb",
    baseUrl: "https://apply.workable.com/htb",
    website: null,
  },
  {
    displayName: "Jacuzzi Group",
    sourceType: "workable" as const,
    atsIdentifier: "jacuzzi-group",
    baseUrl: "https://apply.workable.com/jacuzzi-group",
    website: null,
  },
  {
    displayName: "Jambalaya Group",
    sourceType: "workable" as const,
    atsIdentifier: "jambalaya-group",
    baseUrl: "https://apply.workable.com/jambalaya-group",
    website: null,
  },
  {
    displayName: "King Kong",
    sourceType: "workable" as const,
    atsIdentifier: "kingkong",
    baseUrl: "https://apply.workable.com/kingkong",
    website: null,
  },
  {
    displayName: "Lengow",
    sourceType: "workable" as const,
    atsIdentifier: "lengow",
    baseUrl: "https://apply.workable.com/lengow",
    website: null,
  },
  {
    displayName: "Magic",
    sourceType: "workable" as const,
    atsIdentifier: "magic-careers",
    baseUrl: "https://apply.workable.com/magic-careers",
    website: null,
  },
  {
    displayName: "Motor Coach Industries",
    sourceType: "workable" as const,
    atsIdentifier: "motor-coach-industries",
    baseUrl: "https://apply.workable.com/motor-coach-industries",
    website: null,
  },
  {
    displayName: "MotorK",
    sourceType: "workable" as const,
    atsIdentifier: "motork",
    baseUrl: "https://apply.workable.com/motork",
    website: null,
  },
  {
    displayName: "Ocean Infinity",
    sourceType: "workable" as const,
    atsIdentifier: "ocean-infinity",
    baseUrl: "https://apply.workable.com/ocean-infinity",
    website: null,
  },
  {
    displayName: "Our Future Health",
    sourceType: "workable" as const,
    atsIdentifier: "our-future-health",
    baseUrl: "https://apply.workable.com/our-future-health",
    website: null,
  },
  {
    displayName: "Robotec.ai",
    sourceType: "workable" as const,
    atsIdentifier: "robotec-ai",
    baseUrl: "https://apply.workable.com/robotec-ai",
    website: null,
  },
  {
    displayName: "Simprints",
    sourceType: "workable" as const,
    atsIdentifier: "simprints",
    baseUrl: "https://apply.workable.com/simprints",
    website: null,
  },
  {
    displayName: "Treewalk Consulting Inc.",
    sourceType: "workable" as const,
    atsIdentifier: "treewalk-accounting",
    baseUrl: "https://apply.workable.com/treewalk-accounting",
    website: null,
  },
  {
    displayName: "Weekday AI",
    sourceType: "workable" as const,
    atsIdentifier: "weekday-1",
    baseUrl: "https://apply.workable.com/weekday-1",
    website: null,
  },
  {
    displayName: "Aescape",
    sourceType: "ashby" as const,
    atsIdentifier: "aescape",
    baseUrl: "https://jobs.ashbyhq.com/aescape",
    website: null,
  },
  {
    displayName: "Appfire",
    sourceType: "greenhouse" as const,
    atsIdentifier: "appfire",
    baseUrl: "https://boards.greenhouse.io/appfire",
    website: null,
  },
  {
    displayName: "Art of Problem Solving",
    sourceType: "greenhouse" as const,
    atsIdentifier: "artofproblemsolving",
    baseUrl: "https://job-boards.greenhouse.io/artofproblemsolving",
    website: null,
  },
  {
    displayName: "ASG",
    sourceType: "greenhouse" as const,
    atsIdentifier: "asg",
    baseUrl: "https://boards.greenhouse.io/asg",
    website: null,
  },
  {
    displayName: "Atticus",
    sourceType: "ashby" as const,
    atsIdentifier: "atticus",
    baseUrl: "https://jobs.ashbyhq.com/atticus",
    website: null,
  },
  {
    displayName: "Axle Energy",
    sourceType: "ashby" as const,
    atsIdentifier: "axle-careers",
    baseUrl: "https://jobs.ashbyhq.com/axle-careers",
    website: null,
  },
  {
    displayName: "Boulevard",
    sourceType: "greenhouse" as const,
    atsIdentifier: "boulevard",
    baseUrl: "https://boards.greenhouse.io/boulevard",
    website: null,
  },
  {
    displayName: "CARIAN",
    sourceType: "ashby" as const,
    atsIdentifier: "carian",
    baseUrl: "https://jobs.ashbyhq.com/carian",
    website: null,
  },
  {
    displayName: "DAT",
    sourceType: "greenhouse" as const,
    atsIdentifier: "datsolutions",
    baseUrl: "https://boards.greenhouse.io/datsolutions",
    website: null,
  },
  {
    displayName: "Duolingo",
    sourceType: "greenhouse" as const,
    atsIdentifier: "duolingo",
    baseUrl: "https://job-boards.greenhouse.io/duolingo",
    website: null,
  },
  {
    displayName: "Garner Health",
    sourceType: "greenhouse" as const,
    atsIdentifier: "garnerhealth",
    baseUrl: "https://boards.greenhouse.io/garnerhealth",
    website: null,
  },
  {
    displayName: "Higgsfield",
    sourceType: "ashby" as const,
    atsIdentifier: "higgsfieldai",
    baseUrl: "https://jobs.ashbyhq.com/higgsfieldai",
    website: null,
  },
  {
    displayName: "Homebase",
    sourceType: "ashby" as const,
    atsIdentifier: "homebase",
    baseUrl: "https://jobs.ashbyhq.com/homebase",
    website: null,
  },
  {
    displayName: "Hudu",
    sourceType: "ashby" as const,
    atsIdentifier: "hudu",
    baseUrl: "https://jobs.ashbyhq.com/hudu",
    website: null,
  },
  {
    displayName: "Hughes Hubbard & Reed LLP",
    sourceType: "greenhouse" as const,
    atsIdentifier: "hugheshubbardreedllp",
    baseUrl: "https://job-boards.greenhouse.io/hugheshubbardreedllp",
    website: null,
  },
  {
    displayName: "Huntress Labs",
    sourceType: "greenhouse" as const,
    atsIdentifier: "huntress",
    baseUrl: "https://boards.greenhouse.io/huntress",
    website: null,
  },
  {
    displayName: "Isometric",
    sourceType: "ashby" as const,
    atsIdentifier: "isometric",
    baseUrl: "https://jobs.ashbyhq.com/isometric",
    website: null,
  },
  {
    displayName: "Linear",
    sourceType: "ashby" as const,
    atsIdentifier: "linear",
    baseUrl: "https://jobs.ashbyhq.com/linear",
    website: null,
  },
  {
    displayName: "LinkedIn",
    sourceType: "smartrecruiters" as const,
    atsIdentifier: "linkedin3",
    baseUrl: "https://jobs.smartrecruiters.com/linkedin3",
    website: null,
  },
  {
    displayName: "First Due",
    sourceType: "greenhouse" as const,
    atsIdentifier: "localitymediallcdbafirstdue",
    baseUrl: "https://boards.greenhouse.io/localitymediallcdbafirstdue",
    website: null,
  },
  {
    displayName: "March Networks",
    sourceType: "workable" as const,
    atsIdentifier: "march-networks",
    baseUrl: "https://apply.workable.com/march-networks",
    website: null,
  },
  {
    displayName: "Medallion",
    sourceType: "greenhouse" as const,
    atsIdentifier: "medallionakafirstlayerai",
    baseUrl: "https://boards.greenhouse.io/medallionakafirstlayerai",
    website: null,
  },
  {
    displayName: "MediSpend",
    sourceType: "greenhouse" as const,
    atsIdentifier: "medispend",
    baseUrl: "https://boards.greenhouse.io/medispend",
    website: null,
  },
  {
    displayName: "Next Insurance",
    sourceType: "greenhouse" as const,
    atsIdentifier: "nextinsurance66",
    baseUrl: "https://job-boards.greenhouse.io/nextinsurance66",
    website: null,
  },
  {
    displayName: "Pelico",
    sourceType: "ashby" as const,
    atsIdentifier: "pelico",
    baseUrl: "https://jobs.ashbyhq.com/pelico",
    website: null,
  },
  {
    displayName: "Planet",
    sourceType: "greenhouse" as const,
    atsIdentifier: "planetlabs",
    baseUrl: "https://boards.greenhouse.io/planetlabs",
    website: null,
  },
  {
    displayName: "Praxis Precision Medicines, Inc.",
    sourceType: "greenhouse" as const,
    atsIdentifier: "praxisprecisionmedicines",
    baseUrl: "https://boards.greenhouse.io/praxisprecisionmedicines",
    website: null,
  },
  {
    displayName: "Privacy",
    sourceType: "greenhouse" as const,
    atsIdentifier: "privacy",
    baseUrl: "https://job-boards.greenhouse.io/privacy",
    website: null,
  },
  {
    displayName: "Puffco",
    sourceType: "greenhouse" as const,
    atsIdentifier: "puffco",
    baseUrl: "https://boards.greenhouse.io/puffco",
    website: null,
  },
  {
    displayName: "Questrade",
    sourceType: "greenhouse" as const,
    atsIdentifier: "questrade",
    baseUrl: "https://job-boards.greenhouse.io/questrade",
    website: null,
  },
  {
    displayName: "Render",
    sourceType: "ashby" as const,
    atsIdentifier: "render",
    baseUrl: "https://jobs.ashbyhq.com/render",
    website: null,
  },
  {
    displayName: "Roblox",
    sourceType: "greenhouse" as const,
    atsIdentifier: "roblox",
    baseUrl: "https://job-boards.greenhouse.io/roblox",
    website: null,
  },
  {
    displayName: "SERHANT.",
    sourceType: "greenhouse" as const,
    atsIdentifier: "serhant",
    baseUrl: "https://job-boards.greenhouse.io/serhant",
    website: null,
  },
  {
    displayName: "SolarWinds",
    sourceType: "greenhouse" as const,
    atsIdentifier: "solarwinds",
    baseUrl: "https://job-boards.greenhouse.io/solarwinds",
    website: null,
  },
  {
    displayName: "Spruce",
    sourceType: "ashby" as const,
    atsIdentifier: "spruce",
    baseUrl: "https://jobs.ashbyhq.com/spruce",
    website: null,
  },
  {
    displayName: "Stedi",
    sourceType: "ashby" as const,
    atsIdentifier: "stedi",
    baseUrl: "https://jobs.ashbyhq.com/stedi",
    website: null,
  },
  {
    displayName: "Thorn",
    sourceType: "greenhouse" as const,
    atsIdentifier: "thorn",
    baseUrl: "https://job-boards.greenhouse.io/thorn",
    website: null,
  },
  {
    displayName: "Thyme Care",
    sourceType: "ashby" as const,
    atsIdentifier: "thyme-care",
    baseUrl: "https://jobs.ashbyhq.com/thyme-care",
    website: null,
  },
  {
    displayName: "Trial Library",
    sourceType: "lever" as const,
    atsIdentifier: "triallibrary",
    baseUrl: "https://jobs.lever.co/triallibrary",
    website: null,
  },
  {
    displayName: "UDig",
    sourceType: "greenhouse" as const,
    atsIdentifier: "udig",
    baseUrl: "https://job-boards.greenhouse.io/udig",
    website: null,
  },
  {
    displayName: "Western Digital",
    sourceType: "smartrecruiters" as const,
    atsIdentifier: "westerndigital",
    baseUrl: "https://jobs.smartrecruiters.com/westerndigital",
    website: null,
  },
  {
    displayName: "Xurrent",
    sourceType: "greenhouse" as const,
    atsIdentifier: "xurrent",
    baseUrl: "https://job-boards.greenhouse.io/xurrent",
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

type SeedDbError = {
  message?: string | null;
  code?: string | null;
  details?: string | null;
  hint?: string | null;
  title?: string | null;
  detail?: string | null;
  status?: number | string | null;
};

type SeedQueryResult<T> = {
  data: T;
  error: SeedDbError | null;
  status?: number;
  statusText?: string;
};

type SeedEnsureOptions = { retryDelayMs?: number };

const SEED_DB_ATTEMPTS = 3;
const SEED_DB_RETRY_DELAY_MS = 750;

/** The evening audit asked for Augur on the public card. Other seed names stay as stored. */
export function seedCompanyRename(atsIdentifier: string, currentName: string, displayName: string): string | null {
  if (atsIdentifier === "augurai" && currentName === "Augurai" && displayName === "Augur") return "Augur";
  return null;
}

/** Same rule as public.slugify: lowercase, non-alphanumerics become hyphens. */
export function seedCompanySlug(value: string | null | undefined) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

type SeedCompanyRow = {
  id: string;
  name?: string | null;
  website?: string | null;
  logo_url?: string | null;
  slug?: string | null;
};

function seedCompanyLookupNames(values: Array<string | null | undefined>) {
  const names: string[] = [];
  for (const value of values) {
    const name = String(value || "").trim();
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

async function findExistingSeedCompany(
  sb: SupabaseClient,
  names: Array<string | null | undefined>,
  retryDelayMs: number,
  label: string,
): Promise<SeedCompanyRow | null> {
  const lookupNames = seedCompanyLookupNames(names);
  for (const name of lookupNames) {
    const named = await readSeedRow(`Unable to read ${label} company`, retryDelayMs, () =>
      sb.from("companies").select("id,name,website,logo_url,slug").eq("name", name).maybeSingle(),
    );
    if (named?.id) return named as SeedCompanyRow;
  }
  const seenSlugs = new Set<string>();
  for (const name of lookupNames) {
    const slug = seedCompanySlug(name);
    if (!slug || seenSlugs.has(slug)) continue;
    seenSlugs.add(slug);
    const slugged = await readSeedRow(`Unable to read ${label} company`, retryDelayMs, () =>
      sb.from("companies").select("id,name,website,logo_url,slug").eq("slug", slug).maybeSingle(),
    );
    if (slugged?.id) return slugged as SeedCompanyRow;
  }
  return null;
}

function isSeedCompanySlugConflict(error: SeedDbError | null | undefined, status?: number, statusText?: string) {
  return /companies_slug_key|Key \(slug\)=/i.test(seedDbErrorText(error, status, statusText));
}

function seedDbErrorText(error: SeedDbError | null | undefined, status?: number, statusText?: string) {
  const parts = [error?.message, error?.title, error?.detail, error?.code, error?.details, error?.hint]
    .map((value) => (typeof value === "string" ? value.trim() : ""))
    .filter(Boolean);
  if (typeof status === "number" && status > 0) parts.push(`HTTP ${status}`);
  if (statusText?.trim()) parts.push(statusText.trim());
  if (parts.length > 0) return parts.join(" | ");
  if (!error) return "no row returned";
  try {
    return JSON.stringify(error);
  } catch {
    return "unreadable database error";
  }
}

function isTransientSeedFailure(error: SeedDbError | null | undefined, status?: number) {
  if (status === 0 || status === 408 || status === 429 || (typeof status === "number" && status >= 500)) return true;
  const text = seedDbErrorText(error, status);
  return /timeout|timed out|fetch failed|network|econnreset|etimedout|cloudflare|error code: 522|\b522\b|\b503\b|\b502\b|\b504\b/i.test(
    text,
  );
}

function waitForSeedRetry(ms: number) {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readSeedRow<T>(
  label: string,
  retryDelayMs: number,
  run: () => PromiseLike<SeedQueryResult<T>>,
): Promise<T> {
  let last: SeedQueryResult<T> | null = null;
  for (let attempt = 1; attempt <= SEED_DB_ATTEMPTS; attempt += 1) {
    const result = await run();
    if (!result.error) return result.data;
    last = result;
    if (attempt === SEED_DB_ATTEMPTS || !isTransientSeedFailure(result.error, result.status)) {
      throw new Error(`${label}: ${seedDbErrorText(result.error, result.status, result.statusText)}`);
    }
    await waitForSeedRetry(retryDelayMs * attempt);
  }
  throw new Error(`${label}: ${seedDbErrorText(last?.error, last?.status, last?.statusText)}`);
}

type SeedSourceRow = {
  id: string;
  enabled: boolean | null;
  validation_state: string | null;
  source_type: string | null;
  ats_identifier: string | null;
  company_id: string | null;
  display_name: string | null;
  normalized_url?: string | null;
};

async function lookupSeedSource(
  sb: SupabaseClient,
  board: (typeof SOURCING_SEED_BOARDS)[number],
  retryDelayMs: number,
): Promise<SeedSourceRow | null> {
  const normalizedUrl = seedBoardUrl(board.baseUrl);
  const sourceColumns = "id,enabled,validation_state,source_type,ats_identifier,company_id,display_name,normalized_url";
  const byToken = await readSeedRow(`Unable to read ${board.displayName} source`, retryDelayMs, () =>
    lookupExistingSourcingSource<SeedSourceRow>(sb as never, {
      ats: board.sourceType,
      slug: board.atsIdentifier,
      columns: sourceColumns,
    }),
  );
  if (byToken?.id) return byToken;
  const byUrl = await readSeedRow(`Unable to read ${board.displayName} source`, retryDelayMs, () =>
    sb.from("sourcing_sources").select(sourceColumns).eq("normalized_url", normalizedUrl).limit(1).maybeSingle(),
  );
  if (byUrl?.id) return byUrl as SeedSourceRow;
  if (!atsIdentifierAllowsCaseInsensitiveMatch(board.sourceType)) return null;
  const urlRows = await readSeedRow(`Unable to read ${board.displayName} source`, retryDelayMs, () =>
    sb
      .from("sourcing_sources")
      .select(sourceColumns)
      .eq("source_type", board.sourceType)
      .ilike("normalized_url", escapeIlikeExact(normalizedUrl)),
  );
  return pickExistingSourceRow((urlRows || []) as SeedSourceRow[], board.atsIdentifier);
}

async function ensureOneSeedBoard(
  sb: SupabaseClient,
  board: (typeof SOURCING_SEED_BOARDS)[number],
  options?: SeedEnsureOptions,
): Promise<SeedWrite> {
  const retryDelayMs = options?.retryDelayMs ?? SEED_DB_RETRY_DELAY_MS;
  const normalizedUrl = seedBoardUrl(board.baseUrl);
  let existing = await lookupSeedSource(sb, board, retryDelayMs);

  let companyRow: SeedCompanyRow | null = null;
  let companyId: string | null = null;
  if (existing?.company_id) {
    const linked = await readSeedRow(`Unable to read ${board.displayName} company`, retryDelayMs, () =>
      sb.from("companies").select("id,name,website,logo_url,slug").eq("id", existing!.company_id).maybeSingle(),
    );
    if (linked?.id) {
      const nextName = seedCompanyRename(board.atsIdentifier, linked.name || "", board.displayName);
      if (nextName) {
        const taken = await readSeedRow(`Unable to read ${nextName} company`, retryDelayMs, () =>
          sb.from("companies").select("id").eq("name", nextName).neq("id", linked.id).maybeSingle(),
        );
        if (!taken?.id) {
          const renamed = await sb.from("companies").update({ name: nextName }).eq("id", linked.id);
          if (renamed.error && !/duplicate key|companies_name_unique/i.test(seedDbErrorText(renamed.error, renamed.status))) {
            throw new Error(`Unable to rename ${linked.name || "company"} to ${nextName}: ${seedDbErrorText(renamed.error, renamed.status, renamed.statusText)}`);
          }
          if (!renamed.error) linked.name = nextName;
        }
      }
      companyId = linked.id;
      companyRow = linked;
    }
  }
  if (!companyId) {
    const matched = await findExistingSeedCompany(
      sb,
      [board.displayName, board.atsIdentifier],
      retryDelayMs,
      board.displayName,
    );
    companyId = matched?.id || null;
    companyRow = matched;
  }
  if (!companyId) {
    const slug = seedCompanySlug(board.displayName) || seedCompanySlug(board.atsIdentifier);
    if (slug) {
      const taken = await readSeedRow(`Unable to read ${board.displayName} company`, retryDelayMs, () =>
        sb.from("companies").select("id,name,website,logo_url,slug").eq("slug", slug).maybeSingle(),
      );
      if (taken?.id) {
        companyId = taken.id;
        companyRow = taken as SeedCompanyRow;
      }
    }
  }
  if (!companyId) {
    let created: { id?: string } | null = null;
    let createError: SeedDbError | null = null;
    let createStatus: number | undefined;
    let createStatusText: string | undefined;
    for (let attempt = 1; attempt <= SEED_DB_ATTEMPTS; attempt += 1) {
      const saved = await sb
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
      if (!saved.error && saved.data?.id) {
        created = saved.data;
        break;
      }
      createError = saved.error;
      createStatus = saved.status;
      createStatusText = saved.statusText;
      if (isSeedCompanySlugConflict(saved.error, saved.status, saved.statusText)) {
        const recovered = await findExistingSeedCompany(
          sb,
          [board.displayName, board.atsIdentifier],
          retryDelayMs,
          board.displayName,
        );
        if (recovered?.id) {
          companyId = recovered.id;
          companyRow = recovered;
          created = recovered;
          break;
        }
        throw new Error(`Unable to save ${board.displayName} company: ${seedDbErrorText(saved.error, saved.status, saved.statusText)}`);
      }
      if (attempt === SEED_DB_ATTEMPTS || !isTransientSeedFailure(saved.error, saved.status)) {
        throw new Error(`Unable to save ${board.displayName} company: ${seedDbErrorText(saved.error, saved.status, saved.statusText)}`);
      }
      await waitForSeedRetry(retryDelayMs * attempt);
    }
    if (!companyId) companyId = created?.id || null;
    if (!companyId) {
      throw new Error(`Unable to save ${board.displayName} company: ${seedDbErrorText(createError, createStatus, createStatusText)}`);
    }
  } else {
    const patch: Record<string, unknown> = {};
    if (!companyRow?.website && board.website) patch.website = board.website;
    const logo = faviconForWebsite(board.website);
    if (!companyRow?.logo_url && logo) patch.logo_url = logo;
    if (Object.keys(patch).length > 0) {
      await sb.from("companies").update(patch).eq("id", companyId);
    }
  }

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
    let insertError: SeedDbError | null = null;
    let insertStatus: number | undefined;
    let insertStatusText: string | undefined;
    for (let attempt = 1; attempt <= SEED_DB_ATTEMPTS; attempt += 1) {
      const inserted = await sb.from("sourcing_sources").insert(payload).select("id").single();
      if (!inserted.error && inserted.data?.id) {
        return { name: board.displayName, action: "inserted", id: inserted.data.id };
      }
      insertError = inserted.error;
      insertStatus = inserted.status;
      insertStatusText = inserted.statusText;
      existing = await lookupSeedSource(sb, board, retryDelayMs);
      if (existing?.id) break;
      if (attempt === SEED_DB_ATTEMPTS || !isTransientSeedFailure(inserted.error, inserted.status)) {
        throw new Error(`Unable to insert ${board.displayName}: ${seedDbErrorText(inserted.error, inserted.status, inserted.statusText)}`);
      }
      await waitForSeedRetry(retryDelayMs * attempt);
    }
    if (!existing?.id) {
      throw new Error(`Unable to insert ${board.displayName}: ${seedDbErrorText(insertError, insertStatus, insertStatusText)}`);
    }
  }

  if (existing.enabled !== true && (await latestRunConfirmsDeadAts(sb, existing.id, retryDelayMs))) {
    return { name: board.displayName, action: "unchanged", id: existing.id };
  }

  const storedDisplay = (existing.display_name || "").trim();
  const needsUpdate =
    existing.enabled !== true ||
    existing.validation_state !== "allowed" ||
    existing.source_type !== board.sourceType ||
    existing.ats_identifier !== board.atsIdentifier ||
    (!existing.company_id && Boolean(companyId)) ||
    (storedDisplay.length > 0 && storedDisplay !== board.displayName);

  if (needsUpdate) {
    const updated = await sb.from("sourcing_sources").update(payload).eq("id", existing.id);
    if (updated.error) {
      throw new Error(`Unable to update ${board.displayName}: ${seedDbErrorText(updated.error, updated.status, updated.statusText)}`);
    }
    return { name: board.displayName, action: "updated", id: existing.id };
  }

  return { name: board.displayName, action: "unchanged", id: existing.id };
}

function seedBoardsForEnsure(identifiers?: readonly string[]) {
  if (!identifiers || identifiers.length === 0) return SOURCING_SEED_BOARDS;
  const wanted = new Set(identifiers.map((value) => value.trim().toLowerCase()).filter(Boolean));
  return SOURCING_SEED_BOARDS.filter((board) => wanted.has(board.atsIdentifier.toLowerCase()));
}

type UnlinkedSourceRow = {
  id: string;
  display_name: string | null;
  ats_identifier: string | null;
  company_id: string | null;
};

/**
 * Attach an existing company to a source that has none.
 * Looks up by exact name, then by slug. Never inserts or renames a company.
 */
export async function attachExistingCompaniesToUnlinkedSources(
  sb: SupabaseClient,
  args?: { retryDelayMs?: number; deadline?: number | null },
) {
  const retryDelayMs = args?.retryDelayMs ?? SEED_DB_RETRY_DELAY_MS;
  const rows = await readSeedRow("Unable to read sources without a company", retryDelayMs, () =>
    sb.from("sourcing_sources").select("id,display_name,ats_identifier,company_id").is("company_id", null),
  );
  let attached = 0;
  for (const row of (rows || []) as UnlinkedSourceRow[]) {
    if (!seedWriteAllowed(args?.deadline)) break;
    if (!row?.id || row.company_id) continue;
    const matched = await findExistingSeedCompany(
      sb,
      [row.display_name, row.ats_identifier],
      retryDelayMs,
      row.display_name || row.ats_identifier || "source",
    );
    if (!matched?.id) continue;
    const updated = await sb.from("sourcing_sources").update({ company_id: matched.id }).eq("id", row.id).is("company_id", null);
    if (updated.error) {
      throw new Error(
        `Unable to attach ${row.display_name || row.ats_identifier || "source"} company: ${seedDbErrorText(updated.error, updated.status, updated.statusText)}`,
      );
    }
    attached += 1;
  }
  return { attached };
}

/** Offline full sync used by scripts. The nightly slice uses ensureSeedSlice instead. */
export async function ensureSeedSourcingBoards(
  sb: SupabaseClient,
  args?: { identifiers?: readonly string[]; retryDelayMs?: number },
) {
  const results: SeedWrite[] = [];
  for (const board of seedBoardsForEnsure(args?.identifiers)) {
    results.push(await ensureOneSeedBoard(sb, board, { retryDelayMs: args?.retryDelayMs }));
  }
  if (!args?.identifiers || args.identifiers.length === 0) {
    await attachExistingCompaniesToUnlinkedSources(sb, { retryDelayMs: args?.retryDelayMs });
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

function toStoredSeedSource(row: SourceLookupRow, confirmedDead = false): StoredSeedSource {
  return {
    atsIdentifier: row.ats_identifier,
    normalizedUrl: row.normalized_url,
    enabled: row.enabled === true,
    validationState: row.validation_state || "",
    sourceType: row.source_type || "",
    companyId: row.company_id,
    confirmedDead,
  };
}

async function latestRunConfirmsDeadAts(sb: SupabaseClient, sourceId: string, retryDelayMs: number) {
  const latest = await readSeedRow(`Unable to read source run ${sourceId}`, retryDelayMs, () =>
    sb
      .from("sourcing_source_runs")
      .select("status,error_summary")
      .eq("source_id", sourceId)
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  );
  const run = latest as { status?: string | null; error_summary?: string | null } | null;
  return sourceRunConfirmsDeadAts(run?.status, run?.error_summary);
}

async function confirmedDeadSourceIds(sb: SupabaseClient, sourceIds: readonly string[]) {
  const dead = new Set<string>();
  if (sourceIds.length === 0) return dead;
  const latest = new Map<string, { status?: string | null; error_summary?: string | null }>();
  for (let index = 0; index < sourceIds.length; index += SEED_LOOKUP_CHUNK) {
    const chunk = sourceIds.slice(index, index + SEED_LOOKUP_CHUNK);
    const { data, error, status, statusText } = await sb
      .from("sourcing_source_runs")
      .select("source_id,status,error_summary,started_at")
      .in("source_id", chunk)
      .order("started_at", { ascending: false });
    if (error) throw new Error(`Unable to load seed source runs: ${seedDbErrorText(error, status, statusText)}`);
    for (const row of (data || []) as Array<{ source_id: string; status?: string | null; error_summary?: string | null }>) {
      if (!latest.has(row.source_id)) latest.set(row.source_id, row);
    }
  }
  for (const [sourceId, run] of latest) {
    if (sourceRunConfirmsDeadAts(run.status, run.error_summary)) dead.add(sourceId);
  }
  return dead;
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
    const { data, error, status, statusText } = await sb.from("sourcing_sources").select(columns).in("ats_identifier", chunk);
    if (error) throw new Error(`Unable to load seed sources: ${seedDbErrorText(error, status, statusText)}`);
    for (const row of (data || []) as SourceLookupRow[]) byId.set(row.id, toStoredSeedSource(row));
  }
  const matched = new Set([...byId.values()].map((row) => row.atsIdentifier).filter((value): value is string => Boolean(value)));
  const urls = [...new Set(boards.filter((board) => !matched.has(board.atsIdentifier)).map((board) => seedBoardUrl(board.baseUrl)))];
  for (let index = 0; index < urls.length; index += SEED_LOOKUP_CHUNK) {
    const chunk = urls.slice(index, index + SEED_LOOKUP_CHUNK);
    lookups += 1;
    const { data, error, status, statusText } = await sb.from("sourcing_sources").select(columns).in("normalized_url", chunk);
    if (error) throw new Error(`Unable to load seed sources: ${seedDbErrorText(error, status, statusText)}`);
    for (const row of (data || []) as SourceLookupRow[]) {
      if (!byId.has(row.id)) byId.set(row.id, toStoredSeedSource(row));
    }
  }
  const disabledIds = [...byId.entries()].filter(([, row]) => row.enabled !== true).map(([id]) => id);
  if (disabledIds.length > 0) {
    lookups += 1;
    const dead = await confirmedDeadSourceIds(sb, disabledIds);
    for (const id of dead) {
      const stored = byId.get(id);
      if (stored) byId.set(id, { ...stored, confirmedDead: true });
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
  if (seedWriteAllowed(args?.deadline)) {
    await attachExistingCompaniesToUnlinkedSources(sb, { deadline: args?.deadline });
  }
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
