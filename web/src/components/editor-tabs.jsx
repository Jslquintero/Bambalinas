import { Tabs, TabsList, TabsTrigger, TabsContent } from './ui';
import './editor-tabs.css';

export function EditorTabs({ tabs, value, onChange, label, className = '', listClassName = '', panelClassName = '', listProps, ...props }) {
  return <Tabs value={value} onValueChange={onChange} className={('editor-tabs ' + className).trim()} {...props}>
    <TabsList {...listProps} className={('tabs-list editor-tabs-list ' + listClassName).trim()} aria-label={label}>
      {tabs.map(({ id, label: name, icon: Icon, triggerProps }) => <TabsTrigger key={id} value={id} {...triggerProps}>
        {Icon && <Icon size={15} aria-hidden="true"/>}
        <span>{name}</span>
      </TabsTrigger>)}
    </TabsList>
    {tabs.map(({ id, content, panelProps }) => <TabsContent key={id} value={id} forceMount hidden={value !== id}
      {...panelProps} className={('tabs-content editor-tabs-panel ' + panelClassName).trim()}>
      {content}
    </TabsContent>)}
  </Tabs>;
}
