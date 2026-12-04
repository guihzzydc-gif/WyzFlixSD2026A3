import { lazy, Suspense, type ComponentType, type ReactNode } from "react";

interface DynamicOptions {
  ssr?: boolean;
  loading?: () => ReactNode;
}

export default function dynamic<T extends ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
  options?: DynamicOptions
) {
  const LazyComponent = lazy(loader);
  const Loading = options?.loading;

  return function DynamicWrapper(props: React.ComponentProps<T>) {
    return (
      <Suspense fallback={Loading ? <Loading /> : null}>
        <LazyComponent {...props} />
      </Suspense>
    );
  };
}
