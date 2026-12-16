// Only appended to the copy in the disposable test vault.
const Desk = module.exports
module.exports = class TestDesk extends Desk {
  async onload() {
    await super.onload()
    if (!await this.app.vault.adapter.exists('.obsidian/test-once')) return
    await this.app.vault.adapter.remove('.obsidian/test-once')
    this.app.workspace.onLayoutReady(() => setTimeout(() => this.test(), 1800))
  }
  async test() {
    const results = []
    const check = (name, ok) => { if (!ok) throw Error(name); results.push(name) }
    const wait = () => new Promise(r => setTimeout(r,350))
    const w = this.app.workspace
    try {
      if (this.saved.projectFolder) {
        const other = await this.app.vault.create('其他文档.md','原样保留')
        await w.getLeaf(false).openFile(other,{active:true})
      }
      const daily = w.getMostRecentLeaf(w.rootSplit)
      const original = JSON.stringify(w.getLayout().main)
      if (this.saved.projectFolder) {
        const v = this.app.vault
        const before = w.getLayout()
        const center = w.getLeaf('tab')
        await center.openFile(v.getFileByPath('10Destiney/第3章.md'))
        const left = w.createLeafBySplit(center,'vertical',true)
        const side = w.createLeafBySplit(center,'vertical')
        const paths = {正文:'10Destiney/第3章.md'}
        for (const [kind,l] of [['世界设定',left],['角色',side],['灵感',w.createLeafBySplit(left,'horizontal')],['地区',w.createLeafBySplit(side,'horizontal')]]) {
          const f = await this.create(kind,kind)
          paths[roles[kind]] = f.path
          await l.openFile(f)
        }
        Object.assign(this.saved,{active:true,before,desk:w.getLayout(),paths,live:paths})
        await side.openFile(await this.create('角色','托兰'))
        await v.rename(center.view.file,'10Destiney/第2章.md')
        await center.setViewState({type:'empty'})
        w.rightSplit.collapse()
      }
      const external = w.openPopoutLeaf()
      await external.openFile(this.app.vault.getMarkdownFiles()[0],{active:true})
      await this.start()
      await wait()
      check('separate native desk',this.frames.size===1 && this.panes.正文.getContainer().doc!==document)
      check('unrelated window untouched', !this.owns(external) && !external.getContainer().doc.documentElement.classList.contains('dwd-popout'))
      check('daily layout unchanged',original===JSON.stringify(w.getLayout().main))
      await this.start()
      check('single instance',this.frames.size===1)
      const query = sel => this.panes.正文.getContainer().doc.querySelector(sel) || document.querySelector(sel)
      const all = sel => [...this.panes.正文.getContainer().doc.querySelectorAll(sel),...document.querySelectorAll(sel)]
      if (this.saved.projectFolder) {
        check('renamed chapter',this.panes.正文.view.file.path === '10Destiney/第2章.md')
        check('migrate live character',this.panes.角色.view.file.basename==='托兰')
        check('no unrelated writes',await this.app.vault.read(this.app.vault.getFileByPath('其他文档.md')) === '原样保留')
        check('direct chapter', (await this.create('正文','第4章')).path === '10Destiney/第4章.md')
        for (const k of ['角色','地区','世界设定','灵感','物种','物品'])
          check(k,(await this.create(k,'测试')).path === '10Destiney/'+k+'/测试.md')
        check('no extra roots', !this.app.vault.getAbstractFileByPath('小说工作台') && !this.app.vault.getAbstractFileByPath('10Destiney/正文'))
      }
      await wait()
      const panes = Object.values(this.panes)
      check('five native editors', panes.length === 5 && panes.every(l => l.view instanceof MarkdownView && l.view.getMode()==='source'))
      const [body,left,idea,character,place] = panes.map(l => l.view.containerEl.getBoundingClientRect())
      results.push(panes.map(l => { const {x,y,width,height} = l.view.containerEl.getBoundingClientRect(); return [x,y,width,height] }))
      check('positions',left.x<body.x && body.x<character.x && idea.y>left.y && place.y>character.y)
      const file = await this.create('物种','星鸦')
      await this.show('物种',file)
      check('switch',this.panes.设定.view.file===file)
      await this.app.vault.modify(file,'保留')
      try { await this.create('物种','星鸦') } catch {}
      check('no overwrite',await this.app.vault.read(file)==='保留')
      const view = this.panes.正文.view, ed = view.editor
      w.setActiveLeaf(view.leaf,{focus:true})
      await wait()
      ed.setValue('遇见星鸦。')
      const select = async (label = file.path) => {
        ed.setSelection({line:0,ch:2},{line:0,ch:4})
        this.selection(ed,view)
        await wait()
        const click = async label => {
          const item = all('.suggestion-item').find(el => el.textContent===label)
          if (!item) throw Error('Missing '+label+' '+document.querySelector('.prompt')?.innerText)
          item.click()
          await wait()
        }
        await click('物种')
        await click(label)
      }
      await select()
      query('.modal button:not(.mod-cta)').click()
      await wait()
      check('decline',ed.getValue()==='遇见星鸦。')
      await select()
      query('.modal button.mod-cta').click()
      await wait()
      results.push(ed.getValue())
      check('confirmed link',ed.getValue().includes('[['))
      ed.setValue('遇见雾鲸。')
      await select('＋ 新建 '+this.root+'/物种/雾鲸.md')
      query('.modal button.mod-cta').click()
      await wait()
      check('create from selection',ed.getValue()==='遇见[[雾鲸]]。' && this.panes.设定.view.file.basename==='雾鲸')
      await this.show('物种',file)
      await this.saveDesk()
      const previous = this.panes.正文.getContainer()
      const added = this.newTab(this.panes.正文)
      await added.openFile(file)
      previous.children.forEach((x,i)=>x.setDimension([24,50,26][i]))
      await wait()
      await this.saveDesk()
      previous.win.close()
      await wait()
      check('red button closes separately',!this.frames.size && original===JSON.stringify(w.getLayout().main))
      await this.start()
      await wait()
      check('reopen',Object.keys(this.panes).length===5 && this.panes.设定.view.file===file && this.owns(this.panes.正文))
      const main = this.panes.正文, side = this.panes.角色
      const bounds = l=>l.view.containerEl.getBoundingClientRect()
      check('tab in correct group',main.parent.children.length===2 && main.parent.children[1].view.file===file)
      check('width restored',Math.abs(main.getContainer().children[1].dimension-50)<1)
      await w.revealLeaf(main)
      await wait()
      check('restore geometry',bounds(this.panes.设定).x<bounds(main).x && bounds(main).x<bounds(side).x && bounds(this.panes.地区).y>bounds(side).y)
      const marked = leaf => {
        const el = leaf.view.containerEl
        const css = el.ownerDocument.defaultView.getComputedStyle(el)
        return el.classList.contains('dwd-current') && css.getPropertyValue('--dwd-fill').trim() !== ''
      }
      const lavender = leaf => {
        const tabs = leaf.view.containerEl.closest('.workspace-tabs')
        const tab = tabs.querySelector('.workspace-tab-header.is-active')
        const css = (el, pseudo) => tabs.ownerDocument.defaultView.getComputedStyle(el, pseudo)
        const paper = 'rgb(241, 237, 255)'
        return [tab, ...['.workspace-leaf.mod-active', '.view-header', '.view-content'].map(q => tabs.querySelector(q))]
          .every(el => el && css(el).backgroundColor === paper) &&
          ['::before','::after'].every(p => css(tab,p).boxShadow.includes(paper)) &&
          css(tab.querySelector('.workspace-tab-header-inner-title')).color === 'rgb(73, 53, 132)'
      }
      w.setActiveLeaf(daily,{focus:true})
      await wait()
      check('daily stays neutral',!marked(daily) && !this.owns(daily) && !document.querySelector('.dwd-current'))
      w.setActiveLeaf(main,{focus:true})
      await wait()
      check('highlight main',marked(main) && !marked(side))
      check('continuous lavender in main',lavender(main))
      w.setActiveLeaf(side,{focus:true})
      await wait()
      check('highlight follows focus',marked(side) && !marked(main))
      await this.popout(side.view,false)
      await wait()
      check('move panel',side.view.containerEl.ownerDocument !== document && marked(side))
      check('continuous lavender in popout',lavender(side))
      const compact = leaf => {
        const doc = leaf.view.containerEl.ownerDocument
        const rect = sel => doc.querySelector(sel).getBoundingClientRect()
        return rect('.titlebar').height === 0 && rect('.workspace-tab-header-container').top === 0 &&
          rect('.workspace-tab-header').left >= 74 && rect('.workspace-tab-header-new-tab').width > 0
      }
      check('compact popout only',compact(side) && !document.documentElement.classList.contains('dwd-popout'))
      const extra = await this.popout(side.view,true)
      await wait()
      check('second popout',extra.view.containerEl.ownerDocument !== document &&
        extra.view.containerEl.ownerDocument !== side.view.containerEl.ownerDocument &&
        extra.view.file===side.view.file && marked(extra) && !marked(side))
      extra.view.editor.setValue('旅人')
      await wait()
      check('shared edits',side.view.editor.getValue()==='旅人')
      await this.saveDesk()
      await this.closeDesk()
      await wait()
      check('only daily and unrelated windows remain', this.frames.size===0 && !external.getContainer().win.closed && original===JSON.stringify(w.getLayout().main))
      await this.start()
      await wait()
      const copies = this.leaves().filter(l => l.view.file===this.panes.角色.view.file && l.view instanceof MarkdownView)
      check('restore two popouts',copies.length===2 && new Set(copies.map(l=>l.view.containerEl.ownerDocument)).size===2)
      check('restored compact headers',copies.every(compact))
      check('no global layout calls',JSON.stringify(w.getLayout().main)===original)
      results.push('PASS')
    } catch(e) { results.push(e.stack) }
    await this.app.vault.adapter.write('report.json',JSON.stringify(results,null,2))
  }
}
