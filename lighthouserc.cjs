module.exports = {
  ci: {
    collect: {
      url: [
        "http://127.0.0.1:4175/",
        "http://127.0.0.1:4175/journeys/tripiva-rome-three-days-2026",
      ],
      numberOfRuns: 1,
      settings: { preset: "desktop", chromeFlags: "--no-sandbox --disable-dev-shm-usage" },
    },
    assert: {
      preset: "lighthouse:recommended",
      assertions: {
        "categories:performance": ["warn", { minScore: 0.6 }],
        "categories:accessibility": ["error", { minScore: 0.9 }],
        "categories:best-practices": ["warn", { minScore: 0.9 }],
        "categories:seo": ["warn", { minScore: 0.9 }],
      },
    },
    upload: { target: "filesystem", outputDir: ".lighthouseci" },
  },
};
