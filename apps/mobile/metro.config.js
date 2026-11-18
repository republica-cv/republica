// Metro com a configuração do Expo: deteta o monorepo (pnpm) e resolve os packages
// @republica/* a partir do código-fonte TypeScript (ADR-001, ADR-006).
const { getDefaultConfig } = require('expo/metro-config');

module.exports = getDefaultConfig(__dirname);
