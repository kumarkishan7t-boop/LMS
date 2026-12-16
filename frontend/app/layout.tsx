import { SignInPage } from "./login/page"; 
import { HomePage } from "./page";



export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <HomePage>{children}</HomePage>
      </body>
    </html>
  );
}