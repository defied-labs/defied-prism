import { GITHUB_URL, NPM_CLI_URL, SITE_DESCRIPTION, SITE_HOST, SITE_NAME, SITE_URL } from "@/lib/site";

// WebSite feeds the site name Google shows above results. The project itself
// is SoftwareSourceCode: SoftwareApplication would need ratings or reviews to
// pass Google's rich result validation, and we have none to give honestly.
export const homeSchema = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: SITE_NAME,
      alternateName: ["Prism", SITE_HOST],
      description: SITE_DESCRIPTION,
    },
    {
      "@type": "SoftwareSourceCode",
      name: SITE_NAME,
      url: SITE_URL,
      description: SITE_DESCRIPTION,
      codeRepository: GITHUB_URL,
      programmingLanguage: ["TypeScript", "React", "Vue"],
      license: "https://spdx.org/licenses/MIT.html",
      sameAs: [GITHUB_URL, NPM_CLI_URL],
      isPartOf: { "@id": `${SITE_URL}/#website` },
    },
  ],
};
