/**
 * @wangeditor/editor-for-vue 类型声明补丁：
 * 该包自带类型（dist/src/index.d.ts）但因 package.json exports 映射缺失无法被 vue-tsc 解析。
 * 此处仅声明本项目使用到的 Editor/Toolbar props。
 */
declare module '@wangeditor/editor-for-vue' {
  import type { DefineComponent } from 'vue'
  import type { IDomEditor, IEditorConfig, IToolbarConfig } from '@wangeditor/editor'

  export const Editor: DefineComponent<{
    modelValue?: string
    defaultConfig?: Partial<IEditorConfig>
    mode?: string
    onOnCreated?: (editor: IDomEditor) => void
  }>

  export const Toolbar: DefineComponent<{
    editor?: IDomEditor | null
    defaultConfig?: Partial<IToolbarConfig>
    mode?: string
  }>
}
