// Reports the code rules as warnings in every package, to track the cleanup: `npm run lint:cleanup`.
import baseConfig from './eslint.config.js';
import { codeRulesConfigs } from './eslint.codeRules.js';

const allPackages = ['common', 'server', 'sdk', 'client_host'];

export default [...baseConfig, ...codeRulesConfigs(allPackages, 'warn')];
