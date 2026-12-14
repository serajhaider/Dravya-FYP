import React from 'react';

function renderInline(text) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx} className="font-semibold text-[#10263A]">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={idx} className="px-1.5 py-0.5 rounded bg-white border border-[#E1E8ED] text-xs font-mono">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return <em key={idx}>{part.slice(1, -1)}</em>;
    }
    return part;
  });
}

export function MarkdownMessage({ content }) {
  if (!content) return null;
  const lines = content.split('\n');
  const blocks = [];
  let listItems = [];
  let listType = null;

  const flushList = () => {
    if (listItems.length > 0) {
      blocks.push({ type: listType, items: listItems });
      listItems = [];
      listType = null;
    }
  };

  lines.forEach((raw) => {
    const line = raw.trimEnd();
    const bulletMatch = line.match(/^[-*]\s+(.+)/);
    const numMatch = line.match(/^\d+\.\s+(.+)/);
    const headingMatch = line.match(/^(#{1,3})\s+(.+)/);

    if (bulletMatch) {
      if (listType && listType !== 'ul') flushList();
      listType = 'ul';
      listItems.push(bulletMatch[1]);
    } else if (numMatch) {
      if (listType && listType !== 'ol') flushList();
      listType = 'ol';
      listItems.push(numMatch[1]);
    } else {
      flushList();
      if (headingMatch) {
        blocks.push({ type: 'h', level: headingMatch[1].length, text: headingMatch[2] });
      } else if (line.trim() === '') {
        blocks.push({ type: 'spacer' });
      } else {
        blocks.push({ type: 'p', text: line });
      }
    }
  });
  flushList();

  return (
    <div className="space-y-2 text-sm leading-relaxed">
      {blocks.map((block, idx) => {
        if (block.type === 'spacer') return <div key={idx} className="h-1" />;
        if (block.type === 'h') {
          return (
            <h4 key={idx} className="font-bold text-[#10263A] pt-1">
              {renderInline(block.text)}
            </h4>
          );
        }
        if (block.type === 'ul') {
          return (
            <ul key={idx} className="list-disc pl-5 space-y-1">
              {block.items.map((item, i) => (
                <li key={i}>{renderInline(item)}</li>
              ))}
            </ul>
          );
        }
        if (block.type === 'ol') {
          return (
            <ol key={idx} className="list-decimal pl-5 space-y-1">
              {block.items.map((item, i) => (
                <li key={i}>{renderInline(item)}</li>
              ))}
            </ol>
          );
        }
        return <p key={idx}>{renderInline(block.text)}</p>;
      })}
    </div>
  );
}
