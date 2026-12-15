/**
 * Deburr Scanner Configuration （Version 1.0）
 */

/** 
 * Global Configurations 
 * 
 * These configure the Scanner's behavior throughout the Script.
 * 
 * */

// -- label origin type flag (set to either SUPPLIER or INHOUSE)
var labelOriginType = "INHOUSE"

// ============================= Workstation Config =============================
var processFullName = "4140-CIV-Civic-Assembly"; // ####-AAA-aaaaaaaaa (Linecode-Line-Title), match Database
var scanIPAddress = "172.16.1.88";

// =========================== Supplier Config Related ==========================
var supplierTag = "SUPPLIER";
var supplierProcessFullName = "8888-Supplier-Supplier-Component";  // ####-AAA-aaaaaaaaa (Linecode-Line-Title), match Database
var supplierShift = "1";
var supplierOperator = "SU";


/** 
 * This method is invoked on a successful code read.
 * @param decodeResults - Array of results and scan information produced by the scanner.
 * @param readerProperties - Array of Scanner Properties.
 * @param output - Array allowing customization of the output behavior of the Scanner.
 **/
function onResult(decodeResults, readerProperties, output) {
    // if the result was not successfully decoded, escape immediately
    if (!decodeResults[0].decoded) {
        dmccCommand("OUTPUT.NOREAD");
        return;
    }

    // results decoded successfully; save the raw results
    var rawResults = decodeResults[0].content;

    // perform result pre-processing
    // replace the newline between part number/name with a bar "|"
    rawResults = rawResults.replace(/\r?\n/g, "|");

    // split the string into an array by the bar symbol
    var inputList = rawResults.split("|");

    // judge the QR code belongs to inhouse or supplier
    // inhouse QR code length(8 - 9）
    // supplier QR code length(4 - 5)
    if (inputList.length == 4 || inputList.length == 5) {
        labelOriginType = "SUPPLIER";
    }
    else if (inputList.length == 8 || inputList.length == 9){
        labelOriginType = "INHOUSE"
    }
    else{
        dmccCommand("OUTPUT.NOREAD");
        return;
    }
    
    // remove whitespace, comma, ampersand, and newline characters from each field
    for (var i = 0; i < inputList.length; i++) {
        _string = inputList[i];
        _string = _string.replace(/\s/g, "");
        _string = _string.replace(/\\000026/g, "");
        _string = _string.replace(/\n/g, "");
        _string = _string.replace(",", "")
        inputList[i] = _string;
    }
    
    // create a month name -> number conversion dictionary
    var monthConversions = {
        "Jan": "01",
        "Feb": "02",
        "Mar": "03",
        "Apr": "04",
        "May": "05",
        "Jun": "06",
        "Jul": "07",
        "Aug": "08",
        "Sep": "09",
        "Oct": "10",
        "Nov": "11",
        "Dec": "12"
    }
    
    // get the raw scan date/time information from the Scanner
    var unformattedDate = String(readerProperties.trigger.creationDate).split(" ");
    
    // remove the weekday ([0]) and the timezone information ([5-end])
    unformattedDate = unformattedDate.slice(1, 5)
    
    // convert the month from name to number
    unformattedDate[0] = monthConversions[unformattedDate[0]]
    
    // format the month, day, and year into a date string of format MM/DD/YYYY
    var formattedDate = unformattedDate[0] + "/" + unformattedDate[1] + "/" + unformattedDate[2]
    
    // add the timestamp
    formattedDate += "-" + unformattedDate[3]
    
    // add the Scan date/time to the output
    var outputString = formattedDate;
    
    // add the IP address of the scanner to the output
    // REPLACE ME -- BUT DON'T COMMIT TO GITHUB!
    // CONFIGURE THIS ON THE INDIVIDUAL SCANNER
    outputString += "," + scanIPAddress;
    
    // Complete Supplier  Infor.
    if (labelOriginType == supplierTag) {

        // Process Full Name:
        outputString += "," + supplierProcessFullName.toString();

        // PartNumber:
        outputString += ","  + String(inputList[0]);

        // PartName:
        outputString += ","  + String(inputList[1]);

        // Quantity:
        outputString += ","  + String(inputList[3]);

        // LotNumber:
        outputString += ","  + String(inputList[2]);

        // DieNumber: (Filled by dummy space)
        outputString += ", " ;

        // LabelPrintDate: (Reuse scan date)
        outputString += "," + formattedDate;

        // Shift: (Filled by dummy "1")
        outputString += "," + supplierShift;

        // Operator: (Filled by "SUP")
        outputString += "," + supplierOperator;
    }
    else {
        // inhouse:add the processed Scan results to the output
        for (var i = 0; i < inputList.length; i++) {
            outputString += "," + String(inputList[i]);
        }
    }

    // add a newline character to the end of the output
    outputString += "\n"

    // send pre-processed output the output module and show a message on the screen
    output.content = processFullName + "," + outputString;

    // logic to parse out oled display on scanner
    var oledParse = rawResults.split("|")
    var oledProcess = oledParse[0].split("-")
    if (labelOriginType == supplierTag) {
        output.OLED = labelOriginType + " JBK/Lot# " + oledParse[2] + " Valid Scan";
    }
    else
    {
        if (oledProcess.length == 5) {
            var oledDisplay = oledProcess[2] + "-" + oledProcess[3] + "-" + oledProcess[4] + " JBK/Lot# " + oledParse[3] + " Valid Scan";
            output.OLED = oledDisplay;
        }
        else if (oledProcess.length == 4) {
            var oledDisplay = oledProcess[2] + "-" + oledProcess[3] + " JBK/Lot# " + oledParse[3] + " Valid Scan";
            output.OLED = oledDisplay;
        }
        else {
            var oledDisplay = oledProcess[2] + " JBK/Lot# " + oledParse[3] + " Valid Scan";
            output.OLED = oledDisplay;
        }
    }
}


// ============================= TEST EXPORTS =============================
/* Annotate following code blocks when deploying to production environment
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        onResult: onResult,
        labelOriginType: labelOriginType,
        processFullName: processFullName
    };
}
*/
// =========================== END TEST EXPORTS ===========================