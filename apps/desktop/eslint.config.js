import config from '@republica/config/eslint/react';

export default [...config, { ignores: ['dist/**', 'src-tauri/**'] }];
