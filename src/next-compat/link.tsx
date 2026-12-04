import type { AnchorHTMLAttributes, ReactNode } from "react";
import { Link as RouterLink } from "react-router-dom";

interface LinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  href: string | { pathname?: string };
  replace?: boolean;
  prefetch?: boolean;
  children?: ReactNode;
}

export default function Link({ href, replace, prefetch: _prefetch, children, ...rest }: LinkProps) {
  const target = typeof href === "string" ? href : href?.pathname || "/";
  if (/^(https?:|mailto:|tel:|#)/i.test(target)) {
    return (
      <a href={target} {...rest}>
        {children}
      </a>
    );
  }
  return (
    <RouterLink to={target} replace={replace} {...rest}>
      {children}
    </RouterLink>
  );
}

