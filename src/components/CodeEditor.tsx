import { forwardRef, useEffect, useMemo, useRef, type ReactNode } from 'react';
import Prism from 'prismjs';
import 'prismjs/components/prism-c';
import 'prismjs/components/prism-cpp';
import 'prismjs/components/prism-java';
import 'prismjs/components/prism-python';
import 'prismjs/components/prism-typescript';
import 'prismjs/components/prism-glsl';

Prism.manual = true;

function tokenNodes(tokens: (string | Prism.Token)[], prefix = 'token'): ReactNode[] {
  return tokens.map((token, index) => {
    if (typeof token === 'string') return token;
    const classes = ['token', token.type, ...([] as string[]).concat(token.alias ?? [])].join(' ');
    const content = typeof token.content === 'string'
      ? token.content
      : tokenNodes(Array.isArray(token.content) ? token.content : [token.content], `${prefix}-${index}`);
    return <span className={classes} key={`${prefix}-${index}`}>{content}</span>;
  });
}

export function codeLanguage(technologies: string[], sourceUrl?: string, source = ''): string {
  const tech = technologies.join(' ').toLowerCase();
  if (/\.html?(?:$|\?)/i.test(sourceUrl ?? '') || /^\s*(?:<!doctype|<html|<svg)/i.test(source)) return 'markup';
  if (/\.glsl(?:$|\?)/i.test(sourceUrl ?? '')) return 'glsl';
  if (/processing/i.test(tech)) return 'java';
  if (/cinder|c\+\+/.test(tech)) return 'cpp';
  if (/python/.test(tech)) return 'python';
  if (/typescript/.test(tech)) return 'typescript';
  return 'javascript';
}

const CodeEditor = forwardRef<HTMLTextAreaElement, {
  value: string; language: string; resetKey: number; onChange: (value: string) => void;
}>(function CodeEditor({ value, language, resetKey, onChange }, forwardedRef) {
  const field = useRef<HTMLTextAreaElement | null>(null);
  const gutter = useRef<HTMLDivElement>(null);
  const painted = useRef<HTMLElement>(null);
  const highlighted = useMemo(() => tokenNodes(Prism.tokenize(value + '\n', Prism.languages[language] ?? Prism.languages.javascript)), [value, language]);
  const syncScroll = () => {
    const editor = field.current;
    if (!editor) return;
    if (gutter.current) gutter.current.style.transform = `translateY(${-editor.scrollTop}px)`;
    if (painted.current) painted.current.style.transform = `translate(${-editor.scrollLeft}px, ${-editor.scrollTop}px)`;
  };
  useEffect(() => { field.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    if (field.current) { field.current.scrollTop = 0; field.current.scrollLeft = 0; }
    syncScroll();
  }, [resetKey]);
  return <div className="code-editor">
    <div className="line-numbers" aria-hidden="true"><div className="line-number-lines" ref={gutter}>{value.split('\n').map((_, index) => <span key={index}>{index + 1}</span>)}</div></div>
    <div className="code-input">
      <pre className="code-highlight" aria-hidden="true"><code ref={painted} className={`language-${language}`}>{highlighted}</code></pre>
      <textarea ref={(node) => {
        field.current = node;
        if (typeof forwardedRef === 'function') forwardedRef(node);
        else if (forwardedRef) forwardedRef.current = node;
      }} wrap="off" spellCheck={false} autoCapitalize="off" autoCorrect="off" aria-label="Sketch code editor" value={value} placeholder="// Loading the sketch…" onScroll={syncScroll} onChange={(event) => onChange(event.target.value)} onKeyDown={(event) => {
        if (event.key !== 'Tab') return;
        event.preventDefault();
        const editor = event.currentTarget, start = editor.selectionStart, end = editor.selectionEnd;
        onChange(value.slice(0, start) + '  ' + value.slice(end));
        requestAnimationFrame(() => { editor.selectionStart = editor.selectionEnd = start + 2; });
      }}/>
    </div>
  </div>;
});

export default CodeEditor;
