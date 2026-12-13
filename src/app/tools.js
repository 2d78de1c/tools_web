import { defineAsyncComponent, h } from 'vue'
import PasswordTool from '../features/password/PasswordTool.vue'

function loadTool(loader) {
  return defineAsyncComponent({
    loader,
    loadingComponent: () => h('p', { role: 'status' }, '正在加载工具…'),
    errorComponent: () => h('p', { role: 'alert' }, '工具加载失败，请检查网络后刷新页面。')
  })
}

export const homeTool = {
  id: 'password', name: '密码生成', title: '随机密码生成', group: '生成工具', icon: 'key',
  description: '选择字符和长度，批量生成密码并复制结果。',
  component: PasswordTool
}

export const tools = [
  homeTool,
  {
    id: 'ip', name: 'IP 归属查询', group: '网络工具', icon: 'globe',
    description: '查询公网 IPv4 或 IPv6 地址的归属地、网络组织、ASN 和时区。',
    online: true, cache: false,
    component: loadTool(() => import('../features/ip/IpLookup.vue'))
  },
  {
    id: 'uuid', name: 'UUID 生成', group: '生成工具', icon: 'fingerprint',
    description: '批量生成 UUID v4，每行一个，可一次复制。',
    component: loadTool(() => import('../features/uuid/UuidTool.vue'))
  },
  {
    id: 'hash', name: 'Hash 计算', group: '文本工具', icon: 'hash',
    description: '选择算法，计算 UTF-8 文本的摘要值。',
    component: loadTool(() => import('../features/hash/HashTool.vue'))
  },
  {
    id: 'base64', name: 'Base64 编解码', group: '文本工具', icon: 'code',
    description: '在 UTF-8 文本与 Base64 之间转换。勾选「多行」可逐行编解码。',
    component: loadTool(() => import('../features/base64/Base64Tool.vue'))
  },
  {
    id: 'json', name: 'JSON 格式化', group: '文本工具', icon: 'braces',
    description: '粘贴 JSON 即可自动校验和格式化，支持压缩、转义和 Unicode 转换。',
    compact: true,
    component: loadTool(() => import('../features/json/JsonTool.vue'))
  },
  {
    id: 'curl', name: 'cURL 转 Python', group: '网络工具', icon: 'terminal',
    description: '粘贴 cURL 命令，自动生成使用 requests 的 Python 代码。',
    component: loadTool(() => import('../features/curl/CurlTool.vue'))
  }
]

export function resolveTool(hash) {
  return tools.find(tool => '#' + tool.id === hash) ?? homeTool
}
