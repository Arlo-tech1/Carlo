import ts from 'typescript-eslint'
export default ts.config({ ignores: ['ui/dist/**', 'demo/**'] }, ...ts.configs.recommended)
