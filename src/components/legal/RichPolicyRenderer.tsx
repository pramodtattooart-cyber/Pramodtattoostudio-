'use client';

import React from 'react';
import { sanitizePolicyHtml } from '@/lib/legal-policies';

function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function renderInlineNodes(fragment: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRegex = /<(strong|b|em|i|u)>([\s\S]*?)<\/\1>|<br\s*\/?>/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRegex.exec(fragment)) !== null) {
    if (match.index > lastIndex) {
      const plain = decodeEntities(fragment.slice(lastIndex, match.index).replace(/<[^>]+>/g, ''));
      if (plain) nodes.push(<React.Fragment key={`${keyPrefix}-t-${idx++}`}>{plain}</React.Fragment>);
    }

    if (match[0].toLowerCase().startsWith('<br')) {
      nodes.push(<br key={`${keyPrefix}-br-${idx++}`} />);
    } else {
      const tag = match[1].toLowerCase();
      const inner = renderInlineNodes(match[2], `${keyPrefix}-in-${idx}`);
      if (tag === 'strong' || tag === 'b') {
        nodes.push(
          <strong key={`${keyPrefix}-b-${idx++}`} className="font-black text-slate-950 dark:text-white">
            {inner}
          </strong>
        );
      } else if (tag === 'em' || tag === 'i') {
        nodes.push(
          <em key={`${keyPrefix}-i-${idx++}`} className="italic">
            {inner}
          </em>
        );
      } else if (tag === 'u') {
        nodes.push(
          <span key={`${keyPrefix}-u-${idx++}`} className="underline decoration-sky-500 underline-offset-2">
            {inner}
          </span>
        );
      }
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < fragment.length) {
    const tail = decodeEntities(fragment.slice(lastIndex).replace(/<[^>]+>/g, ''));
    if (tail) nodes.push(<React.Fragment key={`${keyPrefix}-tail-${idx++}`}>{tail}</React.Fragment>);
  }

  return nodes;
}

function parseListItems(innerHtml: string, keyPrefix: string): React.ReactNode[] {
  const items: React.ReactNode[] = [];
  const liRegex = /<li>([\s\S]*?)<\/li>/gi;
  let match: RegExpExecArray | null;
  let idx = 0;
  while ((match = liRegex.exec(innerHtml)) !== null) {
    items.push(
      <li key={`${keyPrefix}-li-${idx++}`} className="leading-relaxed">
        {renderInlineNodes(match[1], `${keyPrefix}-li-in-${idx}`)}
      </li>
    );
  }
  return items;
}

export function RichPolicyRenderer({
  html,
  className = '',
}: {
  html: string;
  className?: string;
}) {
  const cleanHtml = sanitizePolicyHtml(html || '');

  if (!cleanHtml) {
    return (
      <p className="text-sm font-semibold text-slate-500 italic">
        No policy content has been published yet.
      </p>
    );
  }

  const blocks: React.ReactNode[] = [];
  const blockRegex = /<(h1|h2|h3|h4|p|ul|ol|blockquote|div)>([\s\S]*?)<\/\1>|<hr\s*\/?>/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = blockRegex.exec(cleanHtml)) !== null) {
    if (match.index > lastIndex) {
      const stray = cleanHtml.slice(lastIndex, match.index).trim();
      if (stray) {
        blocks.push(
          <p key={`stray-${idx++}`} className="text-slate-700 dark:text-slate-200 font-medium text-sm sm:text-base leading-relaxed">
            {renderInlineNodes(stray, `stray-in-${idx}`)}
          </p>
        );
      }
    }

    if (match[0].toLowerCase().startsWith('<hr')) {
      blocks.push(<hr key={`hr-${idx++}`} className="my-5 border-slate-200 dark:border-slate-700" />);
    } else {
      const tag = match[1].toLowerCase();
      const inner = match[2];

      if (tag === 'h1') {
        blocks.push(
          <h2 key={`h1-${idx++}`} className="text-xl sm:text-2xl font-black text-slate-950 dark:text-white pt-4 first:pt-0 tracking-tight">
            {renderInlineNodes(inner, `h1-in-${idx}`)}
          </h2>
        );
      } else if (tag === 'h2') {
        blocks.push(
          <h3 key={`h2-${idx++}`} className="text-lg sm:text-xl font-black text-slate-950 dark:text-white pt-4 first:pt-0 tracking-tight flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-indigo-600 shrink-0" />
            <span>{renderInlineNodes(inner, `h2-in-${idx}`)}</span>
          </h3>
        );
      } else if (tag === 'h3' || tag === 'h4') {
        blocks.push(
          <h4 key={`h3-${idx++}`} className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100 pt-2">
            {renderInlineNodes(inner, `h3-in-${idx}`)}
          </h4>
        );
      } else if (tag === 'ul') {
        blocks.push(
          <ul key={`ul-${idx++}`} className="list-disc pl-6 space-y-1.5 text-slate-700 dark:text-slate-200 font-medium text-sm sm:text-base">
            {parseListItems(inner, `ul-${idx}`)}
          </ul>
        );
      } else if (tag === 'ol') {
        blocks.push(
          <ol key={`ol-${idx++}`} className="list-decimal pl-6 space-y-1.5 text-slate-700 dark:text-slate-200 font-medium text-sm sm:text-base">
            {parseListItems(inner, `ol-${idx}`)}
          </ol>
        );
      } else if (tag === 'blockquote') {
        blocks.push(
          <blockquote
            key={`bq-${idx++}`}
            className="border-l-4 border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/40 px-4 py-3 rounded-r-xl text-slate-800 dark:text-slate-200 font-semibold text-sm sm:text-base"
          >
            {renderInlineNodes(inner, `bq-in-${idx}`)}
          </blockquote>
        );
      } else {
        blocks.push(
          <p key={`p-${idx++}`} className="text-slate-700 dark:text-slate-200 font-medium text-sm sm:text-base leading-relaxed">
            {renderInlineNodes(inner, `p-in-${idx}`)}
          </p>
        );
      }
    }

    lastIndex = blockRegex.lastIndex;
  }

  if (lastIndex < cleanHtml.length) {
    const tail = cleanHtml.slice(lastIndex).trim();
    if (tail) {
      tail
        .split(/\n{2,}/)
        .filter((l) => l.trim())
        .forEach((para) => {
          blocks.push(
            <p key={`tail-${idx++}`} className="text-slate-700 dark:text-slate-200 font-medium text-sm sm:text-base leading-relaxed">
              {renderInlineNodes(para, `tail-in-${idx}`)}
            </p>
          );
        });
    }
  }

  return <div className={`space-y-3.5 ${className}`}>{blocks}</div>;
}
