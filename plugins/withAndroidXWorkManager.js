const { withProjectBuildGradle } = require('@expo/config-plugins');

const MARKER = '// Balletmate: align WorkManager with current AndroidX runtime';

module.exports = function withAndroidXWorkManager(config) {
  return withProjectBuildGradle(config, (mod) => {
    const contents = mod.modResults.contents;

    if (contents.includes(MARKER)) {
      return mod;
    }

    mod.modResults.contents = `${contents.trimEnd()}

${MARKER}
subprojects {
    configurations.configureEach {
        resolutionStrategy.force("androidx.work:work-runtime:2.12.0")
    }
}
`;

    return mod;
  });
};
