const { Plugin, Modal, SuggestModal, MarkdownView, Notice, Setting, TFolder } = require('obsidian')

const ROOT = '小说工作台'
const roles = { 正文:'正文', 世界设定:'设定', 物种:'设定', 物品:'设定', 灵感:'灵感', 角色:'角色', 地区:'地区' }
const valid = name => name && !/^[.]|[. ]$|[\\/:*?"<>|#^[\]\x00-\x1f]/.test(name) && name.length <= 80

class Picker extends SuggestModal {
  constructor(app, hint, items, choose, initial = '') {
    super(app)
    this.setPlaceholder(hint)
    this.items = items
    this.choose = choose
    this.initial = initial
  }
  onOpen() {
    super.onOpen()
    if (this.initial) {
      this.inputEl.value = this.initial
      this.inputEl.dispatchEvent(new Event('input', {bubbles:true}))
      this.inputEl.select()
    }
  }
  getSuggestions(query) { return this.items(query.trim()) }
  renderSuggestion(item, el) { el.setText(item.label) }
  onChooseSuggestion(item) { this.choose(item) }
}

class ConfirmLink extends Modal {
  constructor(app, source, target, link, done) {
    super(app)
    this.setTitle('将选区替换为链接？')
    this.contentEl.createEl('p', {text: source.file.path + '  →  ' + target.path})
    this.contentEl.createEl('pre', {text:link}).style.whiteSpace = 'pre-wrap'
    new Setting(this.contentEl)
      .addButton(b => b.setButtonText('只打开笔记').onClick(() => { this.close(); done(false) }))
      .addButton(b => b.setButtonText('替换并打开').setCta().onClick(() => { this.close(); done(true) }))
  }
}

module.exports = class WritingDesk extends Plugin {
  get root() { return this.saved.projectFolder || ROOT }

  folder(kind) {
    return this.saved.projectFolder && kind === '正文' ? this.root : this.root + '/' + kind
  }

  belongs(file, kind) {
    if (this.saved.projectFolder && kind === '正文') return file.parent?.path === this.root
    return file.path.startsWith(this.folder(kind) + '/')
  }

  async onload() {
    this.saved = await this.loadData() || {}
    this.panes = {}
    this.frames = new Set()
    const w = this.app.workspace
    w.onLayoutReady(() => {
      // Reconnect only to windows that Obsidian itself restored.
      for (const frame of this.saved.windows || []) {
        const leaf = this.leaves().find(l => l.getContainer().id === frame.id)
        if (!leaf || leaf.getContainer().doc === document) continue
        this.track(leaf)
        for (const node of this.nodes(frame)) {
          const match = w.getLeafById(node.id)
          if (node.role && match && this.owns(match)) this.panes[node.role] = match
        }
      }
      this.highlight()
    })
    this.registerEvent(w.on('active-leaf-change', () => this.highlight()))
    this.registerEvent(w.on('layout-change', () => {
      this.highlight()
      if (this.frames.size && !this.building) {
        clearTimeout(this.timer)
        this.timer = setTimeout(() => this.run(() => this.saveDesk()), 350)
      }
    }))
    this.registerEvent(w.on('window-close', c => {
      if (!this.frames.delete(c)) return
      for (const [role,leaf] of Object.entries(this.panes))
        if (leaf.view.containerEl.ownerDocument === c.doc) delete this.panes[role]
      this.highlight()
    }))
    this.register(() => {
      clearTimeout(this.timer)
      this.action?.button.remove()
      this.current?.classList.remove('dwd-current')
      for (const c of this.frames) c.doc.documentElement.classList.remove('dwd-popout')
    })
    require('obsidian').addIcon('destiny-writing-desk-crystal', '<g fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"><path d="M29 26H17a9 9 0 0 0-9 9v48a9 9 0 0 0 9 9h66a9 9 0 0 0 9-9V35a9 9 0 0 0-9-9H71"/><path d="M50 8 70 57 50 75 30 57Z"/></g>')
    this.addRibbonIcon('destiny-writing-desk-crystal', '打开独立创作窗口', () => this.run(() => this.start()))
    this.addCommand({id:'open',name:'打开小说创作工作台',callback:() => this.run(() => this.start())})
    const cmd = (id,name,fn) => this.addCommand({id,name,checkCallback:checking => {
      const view = w.getActiveViewOfType(MarkdownView)
      if (!this.owns(view?.leaf)) return false
      if (!checking) this.run(() => fn(view))
      return true
    }})
    cmd('popout','将当前面板移到独立窗口',view => this.popout(view,false))
    cmd('duplicate','在新窗口再打开当前笔记',view => this.popout(view,true))
    cmd('save','保存当前创作布局',() => this.saveDesk(true))
    cmd('back','保存并关闭全部创作窗口',() => this.closeDesk())
    cmd('notes','新建或切换创作笔记',() => this.pick())
    for (const kind of Object.keys(roles))
      cmd('note-' + kind, kind + ' · 新建或切换', () => this.pick(kind))
    this.addCommand({id:'selection', name:'从选区创建或关联笔记',
      editorCheckCallback:(checking, editor, view) => {
        if (!this.owns(view.leaf) || !view.file || !editor.getSelection().trim()) return false
        if (!checking) this.selection(editor, view)
        return true
      }})
    this.registerEvent(w.on('editor-menu', (menu, editor, view) => {
      if (!this.owns(view.leaf)) return
      menu.addItem(item => item.setTitle('新建或切换创作笔记').setIcon('file-plus').onClick(() => this.pick()))
      if (view instanceof MarkdownView && view.file) {
        menu.addItem(item => item.setTitle('将当前面板移到独立窗口').setIcon('external-link')
          .onClick(() => this.run(() => this.popout(view, false))))
        menu.addItem(item => item.setTitle('在新窗口再打开当前笔记').setIcon('copy-plus')
          .onClick(() => this.run(() => this.popout(view, true))))
      }
      if (view.file && editor.getSelection().trim())
        menu.addItem(item => item.setTitle('从选区创建或关联笔记').setIcon('link')
          .onClick(() => this.selection(editor, view)))
      menu.addItem(item => item.setTitle('保存并关闭全部创作窗口').setIcon('book')
        .onClick(() => this.run(() => this.closeDesk())))
    }))
  }

  owns(leaf) {
    return !!leaf?.parent && this.frames.has(leaf.getContainer())
  }

  track(leaf) {
    const c = leaf.getContainer()
    if (c.doc === document) throw Error('无法创建独立窗口')
    this.frames.add(c)
    c.doc.documentElement.classList.add('dwd-popout')
  }

  highlight() {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView)
    const here = this.owns(view?.leaf)
    const el = here && view.file?.path.startsWith(this.root + '/') ? view.containerEl : null
    if (this.current !== el) {
      this.current?.classList.remove('dwd-current')
      this.current = el
      el?.classList.add('dwd-current')
    }
    if (this.action && this.action.view !== (here ? view : null)) {
      this.action.button.remove()
      this.action = null
    }
    if (here && !this.action) {
      const button = view.addAction('file-plus','新建或切换创作笔记',() => this.pick())
      this.action = {view,button}
    }
  }

  async popout(view, copy) {
    if (!view?.file || !this.owns(view.leaf)) throw Error('请先点选创作笔记')
    const w = this.app.workspace
    const leaf = copy ? w.openPopoutLeaf() : view.leaf
    if (!copy) w.moveLeafToPopout(leaf)
    this.track(leaf)
    if (copy) await leaf.openFile(view.file, {active:true, state:{mode:'source'}})
    w.setActiveLeaf(leaf,{focus:true})
    await this.saveDesk()
    return leaf
  }

  async run(fn) {
    if (this.busy) return
    this.busy = true
    try { await fn() }
    catch (e) { console.error(e); new Notice('创作工作台 · ' + e.message) }
    finally { this.busy = false }
  }

  selection(editor, view) {
    const text = editor.getSelection()
    this.pick(null, {editor, view, file:view.file, text, from:editor.getCursor('from'),
      to:editor.getCursor('to'), original:editor.getValue()})
  }

  pick(kind, source) {
    if (!kind) {
      new Picker(this.app, '选择笔记类型', q => Object.keys(roles)
        .filter(k => k.includes(q)).map(label => ({label})),
        item => this.pick(item.label, source)).open()
      return
    }
    const initial = source?.text.trim() || ''
    const files = this.app.vault.getMarkdownFiles().filter(f => f !== source?.file)
      .sort((a,b) => Number(this.belongs(b,kind))-Number(this.belongs(a,kind)) || b.stat.mtime-a.stat.mtime)
    new Picker(this.app, kind + ' · 输入名称新建，或搜索全库', q => {
      const found = files.filter(f => f.path.toLowerCase().includes(q.toLowerCase()))
        .slice(0,50).map(file => ({file, label:file.path}))
      if (valid(q) && !this.app.vault.getAbstractFileByPath(this.folder(kind)+'/'+q+'.md'))
        found.splice(found[0]?.file.basename === q ? 1 : 0, 0, {name:q, label:'＋ 新建 ' + this.folder(kind)+'/'+q+'.md'})
      return found
    }, item => this.run(async () => {
      const file = item.file || await this.create(kind, item.name)
      if (!source) return this.show(kind,file)
      const link = this.app.fileManager.generateMarkdownLink(file,source.file.path,'',source.text)
      new ConfirmLink(this.app,source,file,link,yes => this.run(async () => {
        if (yes) {
          const {editor,view,original,from,to,text} = source
          if (this.app.vault.getAbstractFileByPath(file.path) !== file || view.file !== source.file || view.editor !== editor || editor.getValue() !== original ||
              editor.getRange(from,to) !== text || !this.leaves().includes(view.leaf) ||
              this.app.fileManager.generateMarkdownLink(file,source.file.path,'',text) !== link)
            throw Error('原文或链接已变化，未替换。请重新选择。')
          editor.replaceRange(link,from,to)
        }
        await this.show(kind,file,source.view.leaf)
      })).open()
    }), initial.split(/\r?\n/)[0].slice(0,80)).open()
  }

  async create(kind,name) {
    if (!valid(name)) throw Error('请使用简短、有效的文件名')
    const v = this.app.vault
    for (const path of new Set([this.root,this.folder(kind)])) {
      const existing = v.getAbstractFileByPath(path)
      if (!existing) await v.createFolder(path)
      else if (!(existing instanceof TFolder)) throw Error(path + ' 已被文件占用')
    }
    const path = this.folder(kind)+'/'+name+'.md'
    if (v.getAbstractFileByPath(path)) throw Error('已存在同名文件，未覆盖')
    return v.create(path,'')
  }

  leaves() {
    const result = []
    this.app.workspace.iterateAllLeaves(l => { result.push(l) })
    return result
  }

  newTab(anchor) {
    const w = this.app.workspace
    w.setActiveLeaf(anchor,{focus:false})
    const leaf = w.getLeaf('tab')
    if (leaf.parent !== anchor.parent) {
      leaf.detach()
      throw Error('无法在目标面板创建标签页')
    }
    return leaf
  }

  async show(kind,file,protect) {
    const w = this.app.workspace, role = roles[kind]
    const leaves = this.leaves().filter(l => this.owns(l))
    if (!leaves.length) throw Error('创作窗口已关闭')
    let leaf = leaves.find(l => l.getViewState().state?.file === file.path)
    if (!leaf) {
      leaf = this.panes[role]
      if (!leaves.includes(leaf) || leaf === protect || leaf.getViewState().pinned)
        leaf = this.newTab(leaves.includes(leaf) ? leaf : leaves[0])
      await leaf.openFile(file,{active:true,state:{mode:'source'}})
      this.panes[role] = leaf
    }
    await w.revealLeaf(leaf)
    w.setActiveLeaf(leaf,{focus:true})
    leaf.getContainer().win.focus()
    await this.saveDesk()
  }

  nodes(node) {
    return node.children ? node.children.flatMap(child => this.nodes(child)) : [node]
  }

  // Upgrade only the extra leaves created by 0.2.x. Never replay an old global workspace.
  legacy() {
    const {before,desk,active,live} = this.saved
    const paths = {...live}, retire = []
    if (active && before?.main && desk?.main) {
      const original = new Set(this.nodes(before.main).map(n => n.id))
      for (const n of this.nodes(desk.main)) {
        if (original.has(n.id)) continue
        const role = Object.keys(this.saved.paths || {}).find(k => this.saved.paths[k] === n.state?.state?.file)
        const leaf = this.app.workspace.getLeafById(n.id)
        if (!role || !leaf || leaf.getContainer().doc !== document) continue
        const path = leaf.getViewState().state?.file
        if (path?.startsWith(this.root+'/')) {
          paths[role] = path
          retire.push(leaf)
        } else if (role === '正文' && leaf.getViewState().type === 'empty') retire.push(leaf)
      }
    }
    return {paths,retire}
  }

  async start() {
    const w = this.app.workspace
    const existing = [...this.frames].find(c => !c.win.closed)
    if (existing) { existing.win.focus(); return }
    const {paths,retire} = this.legacy()
    this.panes = {}
    this.building = true
    try {
      if (this.saved.windows?.length) {
        for (const frame of this.saved.windows) {
          const {x,y,width,height} = frame
          const leaf = w.openPopoutLeaf({x,y,size:{width,height}})
          this.track(leaf)
          await this.rebuild(frame,leaf)
        }
      } else {
        const current = w.getMostRecentLeaf(w.rootSplit)?.view.file
        const body = current && this.belongs(current,'正文') ? current : null
        const files = this.app.vault.getMarkdownFiles().sort((a,b) => b.stat.mtime-a.stat.mtime)
        const docs = {}
        for (const kind of ['正文','世界设定','灵感','角色','地区']) {
          docs[kind] = (kind === '正文' && body) || (paths[roles[kind]] && this.app.vault.getFileByPath(paths[roles[kind]]))
            || files.find(f => this.belongs(f,kind)) || await this.create(kind,kind === '正文' ? '第一章' : kind)
        }
        const main = w.openPopoutLeaf({size:{width:Math.min(1240,screen.availWidth),height:Math.min(840,screen.availHeight)}})
        this.track(main)
        const left = w.createLeafBySplit(main,'vertical',true), right = w.createLeafBySplit(main,'vertical')
        this.panes = {正文:main, 设定:left, 灵感:w.createLeafBySplit(left,'horizontal'), 角色:right, 地区:w.createLeafBySplit(right,'horizontal')}
        for (const [kind,file] of Object.entries(docs))
          await this.panes[roles[kind]].openFile(file,{active:false,state:{mode:'source'}})
      }
      const main = this.panes.正文
      if (this.owns(main) && !this.saved.windows?.length) w.setActiveLeaf(main,{focus:true})
      // Only retire the old panels after all their replacements are open.
      for (const leaf of retire) leaf.detach()
      if (retire.length) {
        if (!this.saved.before.left?.collapsed) w.leftSplit.expand()
        if (!this.saved.before.right?.collapsed) w.rightSplit.expand()
      }
      for (const key of ['active','before','desk','paths','live']) delete this.saved[key]
      this.highlight()
    } catch (e) {
      // Keep the last good saved layout if a native tab could not be restored.
      const partial = [...this.frames]
      this.frames.clear()
      for (const c of partial) c.win.close()
      throw e
    } finally { this.building = false }
    await this.saveDesk()
  }

  // Rebuild only this window, using native splits and tabs.
  async rebuild(node,leaf) {
    const w = this.app.workspace
    if (node.type === 'leaf') {
      if (node.role) this.panes[node.role] = leaf
      const path = node.state.state?.file
      if (!path || this.app.vault.getFileByPath(path)) await leaf.setViewState({...node.state,active:false})
      else new Notice('未找到原笔记，保留空标签页 · ' + path)
      return
    }
    const items = [leaf]
    if (node.type === 'tabs') {
      // Obsidian reuses an empty tab. Populate it before requesting the next one.
      for (const [i,child] of node.children.entries()) {
        if (i) items.push(this.newTab(items[i-1]))
        await this.rebuild(child,items[i])
      }
      await w.revealLeaf(items[node.currentTab || 0])
      return
    }
    for (let i=1;i<node.children.length;i++)
      items.push(w.createLeafBySplit(items[i-1],node.direction))
    for (const [index,child] of node.children.entries())
      await this.rebuild(child,items[index])
    if (node.children.some(child => child.dimension)) {
      // Obsidian has no public setter for split percentages.
      const parent = leaf.getContainer()
      const split = node.type === 'window' ? parent : this.commonSplit(items)
      if (split?.children?.length === items.length) {
        node.children.forEach((child,i) => split.children[i].setDimension?.(child.dimension))
        split.recomputeChildrenDimensions?.()
      }
    }
  }

  commonSplit(items) {
    let split = items[0].parent
    while (split && !split.containerEl?.contains(items.at(-1).view.containerEl)) split = split.parent
    return split
  }

  async saveDesk(notify=false) {
    if (this.building || !this.frames.size) return
    const w = this.app.workspace
    const floating = w.getLayout().floating?.children || []
    const windows = []
    for (const c of this.frames) {
      const frame = floating.find(f => f.id === c.id)
      if (!frame?.children.length) continue
      for (const n of this.nodes(frame)) {
        const leaf = w.getLeafById(n.id)
        n.role = Object.keys(this.panes).find(k => this.panes[k] === leaf)
      }
      windows.push(frame)
    }
    if (!windows.length) return
    const unchanged = JSON.stringify(this.saved.windows) === JSON.stringify(windows)
    this.saved.windows = windows
    if (unchanged && !notify) return
    await this.saveData(this.saved)
    if (notify) new Notice('已保存独立创作窗口布局')
  }

  async closeDesk() {
    clearTimeout(this.timer)
    await this.saveDesk()
    for (const c of [...this.frames]) c.win.close()
  }
}
