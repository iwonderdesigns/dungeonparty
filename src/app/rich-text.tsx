import { memo } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkBreaks from "remark-breaks";

// Adventure text comes from the GM. Keep HTML inert and never fetch media
// supplied in a description. Only explicit web links can leave the game.
const components: Components = {
  img: ({ alt }) => <>{alt}</>,
  a: ({ href, children }) =>
    href && /^https?:\/\//i.test(href) ? (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    ) : (
      <>{children}</>
    ),
};

export const RichText = memo(function RichText({
  children,
  story = false,
}: {
  children?: string;
  story?: boolean;
}) {
  if (!children?.trim()) return null;
  return (
    <div className={story ? "rich-text story" : "rich-text"}>
      <Markdown components={components} remarkPlugins={[remarkBreaks]}>
        {children}
      </Markdown>
    </div>
  );
});
