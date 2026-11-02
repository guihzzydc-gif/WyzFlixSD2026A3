"use client";

import { Toaster as Sonner, toast as rawSonnerToast } from "sonner";
import { WyzToastCard, ToastType } from "./wyz-toast";
import { useTheme } from '@/components/theme-provider';
import { getTheme } from '@/lib/themes';

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  const { activeTheme } = useTheme();
  return (
    <Sonner
      className="toaster group"
      theme={getTheme(activeTheme).light ? 'light' : 'dark'}
      position="bottom-right"
      toastOptions={{
        unstyled: true,
        className: "p-0 bg-transparent border-0 shadow-none pointer-events-auto",
      }}
      {...props}
    />
  );
};

// Global WyzFlix styled toast proxy
const toast = (message: any, options?: any) => {
  if (typeof message === "string") {
    return rawSonnerToast.custom(
      (id) => <WyzToastCard id={id} message={message} type="default" />,
      { duration: 3500, ...options }
    );
  }
  return rawSonnerToast(message, options);
};

toast.success = (message: any, options?: any) => {
  if (typeof message === "string") {
    return rawSonnerToast.custom(
      (id) => <WyzToastCard id={id} message={message} type="success" />,
      { duration: 3500, ...options }
    );
  }
  return rawSonnerToast.success(message, options);
};

toast.error = (message: any, options?: any) => {
  if (typeof message === "string") {
    return rawSonnerToast.custom(
      (id) => <WyzToastCard id={id} message={message} type="error" />,
      { duration: 4000, ...options }
    );
  }
  return rawSonnerToast.error(message, options);
};

toast.info = (message: any, options?: any) => {
  if (typeof message === "string") {
    return rawSonnerToast.custom(
      (id) => <WyzToastCard id={id} message={message} type="info" />,
      { duration: 3500, ...options }
    );
  }
  return rawSonnerToast.info(message, options);
};

toast.warning = (message: any, options?: any) => {
  if (typeof message === "string") {
    return rawSonnerToast.custom(
      (id) => <WyzToastCard id={id} message={message} type="warning" />,
      { duration: 3500, ...options }
    );
  }
  return rawSonnerToast.warning(message, options);
};

toast.dismiss = rawSonnerToast.dismiss;
toast.custom = rawSonnerToast.custom;
toast.message = rawSonnerToast.message;
toast.promise = rawSonnerToast.promise;
toast.loading = (message: any, options?: any) => {
  if (typeof message === "string") {
    return rawSonnerToast.custom(
      (id) => <WyzToastCard id={id} message={message} type="info" />,
      { duration: 10000, ...options }
    );
  }
  return rawSonnerToast.loading(message, options);
};

export { Toaster, toast };

