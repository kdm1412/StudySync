import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { XCircle } from "lucide-react";

const PaymentFailed = () => {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <Card className="w-full max-w-sm text-center">
        <CardContent className="p-8">
          <XCircle className="mx-auto mb-4 h-16 w-16 text-destructive" />
          <h1 className="mb-2 text-2xl font-bold text-foreground">Payment Failed</h1>
          <p className="mb-6 text-sm text-muted-foreground">
            Something went wrong with your payment. Please try again or contact support.
          </p>
          <div className="space-y-3">
            <Button className="w-full" size="lg" onClick={() => window.history.back()}>
              Try Again
            </Button>
            <Link to="/">
              <Button variant="outline" className="w-full">
                Back to Courses
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default PaymentFailed;
