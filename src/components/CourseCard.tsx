import { Link } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { type Course, formatPrice } from "@/lib/course";

interface CourseCardProps {
  course: Course;
}

const CourseCard = ({ course }: CourseCardProps) => {
  return (
    <Card className="group card-enter overflow-hidden transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-lg">
      <div className="aspect-video overflow-hidden">
        <img
          src={course.thumbnail_url}
          alt={course.title}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          loading="lazy"
        />
      </div>
      <CardContent className="p-4">
        <span className="mb-2 inline-block rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
          {course.category}
        </span>
        <h3 className="mb-1 line-clamp-2 text-base font-semibold text-foreground">
          {course.title}
        </h3>
        <p className="mb-3 line-clamp-2 text-sm text-muted-foreground">
          {course.short_description}
        </p>
        <div className="flex items-center justify-between">
          <span className="text-lg font-bold text-foreground">
            {formatPrice(course.price)}
          </span>
          <Link to={`/courses/${course.slug}`}>
            <Button size="sm" variant="outline">
              View Course
            </Button>
          </Link>
        </div>
      </CardContent>
    </Card>
  );
};

export default CourseCard;
