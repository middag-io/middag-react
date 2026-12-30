/**
 * The fields that FormField loads only when one is drawn. A test that draws them
 * imports this file, so that what it waits for is the screen, and not the disk:
 * the code of a calendar alone may take seconds on a busy machine.
 */
import "@/base/form/fields/DateField";
import "@/base/form/fields/DateRangeField";
import "@/base/form/fields/DocumentField";
import "@/base/form/fields/PhoneField";
import "@/base/form/fields/RichTextField";
