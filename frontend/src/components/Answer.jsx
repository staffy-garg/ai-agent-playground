import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

// react-markdown does not render raw HTML. Images are also dropped: the answer
// can be influenced by web content, and loading an image URL could leak data.
export default function Answer({ text }) {
  return (
    <div className="markdown">
      <Markdown
        remarkPlugins={[remarkGfm]}
        disallowedElements={['img']}
        components={{ a: ({ node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" /> }}
      >
        {text}
      </Markdown>
    </div>
  );
}
