import { InkEngine, type InkEngineOptions, type InkConfiguration, type InkStats, type Motif, type Quality, type Renderer, type Theme } from 'ink-breath';
import { InkScene, type InkSceneProps, type InkSceneHandle } from 'ink-breath/vue';
// 正式包入口类型检查；故意错误必须被 TypeScript 拒绝。
const options: InkEngineOptions = { container: document.createElement('div'), renderer: 'auto', quality: 'medium' };
const configuration: InkConfiguration = { auto: false, density: .64 };
const props: InkSceneProps = { motif: 'lotus-fish', theme: 'dark', active: false };
// @ts-expect-error 非法主题应在消费包边界被拒绝。
const invalid: InkSceneProps = { theme: 'sepia' };
// @ts-expect-error 非法意象应在 SFC 类型声明中被拒绝。
const invalidComponentProps: InstanceType<typeof InkScene>['$props'] = { motif: 'shark' };
export type PublicTypes = [InkStats, Motif, Quality, Renderer, Theme, InkSceneHandle];
export { options, configuration, props, invalid, invalidComponentProps, InkEngine };
